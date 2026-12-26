package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strings"
	"time"
)

const defaultHolidayCalendar = "en-gb.finnish#holiday@group.v.calendar.google.com"

var googleCalendarAPI = "https://www.googleapis.com/calendar/v3"
var googleHolidayHTTPClient = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

type GoogleHolidayResult struct {
	Days       []string `json:"days"`
	CalendarID string   `json:"calendarId"`
	VerifiedAt string   `json:"verifiedAt"`
	From       string   `json:"from"`
	To         string   `json:"to"`
}

type googleHolidayEvent struct {
	Description string `json:"description"`
	Status      string `json:"status"`
	Start       struct {
		Date string `json:"date"`
	} `json:"start"`
	End struct {
		Date string `json:"date"`
	} `json:"end"`
}

// fetchGoogleHolidays reads the year before, the requested year, and the year
// after, using the same local OAuth token source as primary calendar reads.
func fetchGoogleHolidays(parent context.Context, date string) (GoogleHolidayResult, error) {
	parsed, err := time.Parse(time.DateOnly, date)
	if err != nil || parsed.Format(time.DateOnly) != date {
		return GoogleHolidayResult{}, errors.New("invalid calendar date")
	}
	ctx, cancel := context.WithTimeout(parent, 25*time.Second)
	defer cancel()
	token, err := calendarAccessToken(ctx)
	if err != nil {
		return GoogleHolidayResult{}, err
	}

	calendarID := strings.TrimSpace(os.Getenv("SCRATCHPAD_HOLIDAY_CALENDAR"))
	if calendarID == "" {
		calendarID = defaultHolidayCalendar
	}
	from := time.Date(parsed.Year()-1, 1, 1, 0, 0, 0, 0, time.UTC).Format(time.DateOnly)
	to := time.Date(parsed.Year()+2, 1, 1, 0, 0, 0, 0, time.UTC).Format(time.DateOnly)
	query := url.Values{
		"timeMin": {from + "T00:00:00Z"}, "timeMax": {to + "T00:00:00Z"},
		"singleEvents": {"true"}, "orderBy": {"startTime"}, "maxResults": {"2500"},
		"fields": {"items(description,start,end,status),nextPageToken"},
	}
	days := map[string]bool{}
	seenTokens := map[string]bool{}
	for {
		endpoint := strings.TrimRight(googleCalendarAPI, "/") + "/calendars/" + url.PathEscape(calendarID) + "/events?" + query.Encode()
		req, reqErr := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
		if reqErr != nil {
			return GoogleHolidayResult{}, errCalendarRead
		}
		req.Header.Set("Authorization", "Bearer "+token)
		response, callErr := googleHolidayHTTPClient.Do(req)
		if callErr != nil {
			return GoogleHolidayResult{}, errCalendarRead
		}
		var page struct {
			Items         []googleHolidayEvent `json:"items"`
			NextPageToken string               `json:"nextPageToken"`
			Error         struct {
				Errors []struct {
					Reason string `json:"reason"`
				} `json:"errors"`
			} `json:"error"`
		}
		decodeErr := json.NewDecoder(io.LimitReader(response.Body, 8<<20)).Decode(&page)
		response.Body.Close()
		if response.StatusCode == http.StatusUnauthorized {
			return GoogleHolidayResult{}, ErrCalendarDenied
		}
		if response.StatusCode == http.StatusForbidden {
			for _, apiErr := range page.Error.Errors {
				if apiErr.Reason == "forbidden" || apiErr.Reason == "insufficientPermissions" {
					return GoogleHolidayResult{}, ErrCalendarDenied
				}
			}
		}
		if response.StatusCode != http.StatusOK || decodeErr != nil {
			return GoogleHolidayResult{}, errCalendarRead
		}
		for _, event := range page.Items {
			if event.Status == "cancelled" || event.Start.Date == "" || event.End.Date == "" || strings.ToLower(strings.TrimSpace(event.Description)) != "public holiday" {
				continue
			}
			start, e1 := time.Parse(time.DateOnly, event.Start.Date)
			end, e2 := time.Parse(time.DateOnly, event.End.Date)
			if e1 != nil || e2 != nil || end.Before(start) {
				return GoogleHolidayResult{}, errCalendarRead
			}
			for day, count := start, 0; day.Before(end) && day.Format(time.DateOnly) < to && count < 370; day, count = day.AddDate(0, 0, 1), count+1 {
				if day.Format(time.DateOnly) >= from {
					days[day.Format(time.DateOnly)] = true
				}
			}
		}
		if page.NextPageToken == "" {
			break
		}
		if seenTokens[page.NextPageToken] {
			return GoogleHolidayResult{}, errCalendarRead
		}
		seenTokens[page.NextPageToken] = true
		query.Set("pageToken", page.NextPageToken)
	}
	if len(days) == 0 {
		return GoogleHolidayResult{}, errors.New("Google Calendar returned no public holidays; previous data must be retained")
	}
	result := GoogleHolidayResult{CalendarID: calendarID, From: from, To: to, VerifiedAt: time.Now().UTC().Format(time.RFC3339Nano)}
	for day := range days {
		result.Days = append(result.Days, day)
	}
	sort.Strings(result.Days)
	return result, nil
}
