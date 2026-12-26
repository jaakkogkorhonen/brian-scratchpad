package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

type GooglePerson struct {
	Email string `json:"email"`
	Name  string `json:"name"`
}
type GoogleEvent struct {
	SalesTrack bool           `json:"salesTrack,omitempty"`
	EventType  string         `json:"eventType,omitempty"`
	ID         string         `json:"id"`
	Title      string         `json:"title"`
	Start      string         `json:"start"`
	End        string         `json:"end"`
	Organizer  string         `json:"organizer"`
	AllDay     bool           `json:"allDay"`
	Attendees  []GooglePerson `json:"attendees"`
}
type calendarTime struct{ Date, DateTime string }
type rawEvent struct {
	ID, Summary, Status, EventType, Description string
	Start, End                                  calendarTime
	Organizer                                   struct{ Email string }
	Attendees                                   []struct {
		Email, DisplayName, ResponseStatus string
		Self, Resource                     bool
	}
}

var ErrCalendarDenied = errors.New("Kalenterin lukuoikeus puuttuu. Tarkista Google-valtuutus.")
var errCalendarSource = errors.New("Suora päivitys ei ole käytössä. Tarvitaan Google Kalenterin lukuoikeus. Paikallinen kopio säilyy.")
var errCalendarRead = errors.New("Kalenterin päivitys epäonnistui. Näytetään viimeisin paikallinen kopio.")

func (r rawEvent) event() (GoogleEvent, bool) {
	if r.Status == "cancelled" || r.EventType == "workingLocation" || r.ID == "" {
		return GoogleEvent{}, false
	}
	e := GoogleEvent{SalesTrack: strings.Contains(strings.ToLower(r.Description), "sales track"), EventType: r.EventType, ID: r.ID, Title: r.Summary, Start: r.Start.DateTime, End: r.End.DateTime, Organizer: r.Organizer.Email, Attendees: []GooglePerson{}}
	if e.Title == "" {
		e.Title = "Varattu"
	}
	if r.Start.Date != "" {
		e.Start = r.Start.Date
		e.End = r.End.Date
		e.AllDay = true
	}
	seen := map[string]bool{}
	for _, a := range r.Attendees {
		if a.Self && a.ResponseStatus == "declined" {
			return GoogleEvent{}, false
		}
		email := strings.ToLower(strings.TrimSpace(a.Email))
		if a.Self || a.Resource || a.ResponseStatus == "declined" || email == "" || seen[email] {
			continue
		}
		seen[email] = true
		e.Attendees = append(e.Attendees, GooglePerson{email, a.DisplayName})
	}
	return e, e.Start != "" && e.End != ""
}
func calendarAccessToken(ctx context.Context) (string, error) {
	token := googleAccess(ctx)
	if token == "" {
		helper := os.Getenv("SCRATCHPAD_CALENDAR_TOKEN_HELPER")
		if !filepath.IsAbs(helper) {
			return "", errCalendarSource
		}
		out, err := exec.CommandContext(ctx, helper).Output()
		token = strings.TrimSpace(string(out))
		if err != nil || token == "" || strings.ContainsAny(token, " \r\n\t") {
			return "", errCalendarSource
		}
	}
	return token, nil
}

func fetchGoogle(parent context.Context, date string) ([]GoogleEvent, error) {
	ctx, cancel := context.WithTimeout(parent, 25*time.Second)
	defer cancel()
	start, err := time.ParseInLocation(time.DateOnly, date, time.Local)
	if err != nil {
		return nil, errCalendarRead
	}
	token, err := calendarAccessToken(ctx)
	if err != nil {
		return nil, err
	}
	client := http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	query := url.Values{"timeMin": {start.Format(time.RFC3339)}, "timeMax": {start.AddDate(0, 0, 1).Format(time.RFC3339)}, "singleEvents": {"true"}, "orderBy": {"startTime"}, "maxResults": {"250"}, "fields": {"nextPageToken,items(id,summary,description,status,eventType,start,end,organizer(email),attendees(email,displayName,self,resource,responseStatus))"}}
	events := []GoogleEvent{}
	for {
		req, err := http.NewRequestWithContext(ctx, "GET", "https://www.googleapis.com/calendar/v3/calendars/primary/events?"+query.Encode(), nil)
		if err != nil {
			return nil, errCalendarRead
		}
		req.Header.Set("Authorization", "Bearer "+token)
		response, err := client.Do(req)
		if err != nil {
			return nil, errCalendarRead
		}
		var page struct {
			Items         []rawEvent
			NextPageToken string
			Error         struct{ Errors []struct{ Reason string } }
		}
		err = json.NewDecoder(io.LimitReader(response.Body, 8<<20)).Decode(&page)
		response.Body.Close()
		if response.StatusCode == 401 {
			return nil, ErrCalendarDenied
		}
		if response.StatusCode == 403 && len(page.Error.Errors) > 0 {
			switch page.Error.Errors[0].Reason {
			case "forbidden", "insufficientPermissions":
				return nil, ErrCalendarDenied
			}
		}
		if response.StatusCode != 200 || err != nil {
			return nil, errCalendarRead
		}
		for _, raw := range page.Items {
			if e, ok := raw.event(); ok {
				events = append(events, e)
			}
		}
		if page.NextPageToken == "" {
			break
		}
		query.Set("pageToken", page.NextPageToken)
	}
	return events, nil
}

// Import a minimal, already authorized primary-calendar day from a trusted local connector.
func importCalendar(date string) error {
	var events []GoogleEvent
	if err := json.NewDecoder(io.LimitReader(os.Stdin, 8<<20)).Decode(&events); err != nil || events == nil || !validLocalDate(date) {
		return errors.New("invalid calendar day")
	}
	start, _ := time.ParseInLocation(time.DateOnly, date, time.Local)
	for _, e := range events {
		layout := time.RFC3339
		if e.AllDay {
			layout = time.DateOnly
		}
		a, ea := time.ParseInLocation(layout, e.Start, time.Local)
		b, eb := time.ParseInLocation(layout, e.End, time.Local)
		if ea != nil || eb != nil || !a.Before(b) || !a.Before(start.AddDate(0, 0, 1)) || !b.After(start) {
			return errors.New("invalid event interval")
		}
	}
	dir, err := dataDirectory()
	if err != nil {
		return err
	}
	db, err := openDB(filepath.Join(dir, "scratchpad.db"))
	if err != nil {
		return err
	}
	defer db.Close()
	if err = replaceCalendar(db, date, events); err != nil {
		return err
	}
	fmt.Println(date, len(events))
	return nil
}
