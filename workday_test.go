package main

import (
	"testing"
	"time"
)

func TestPlanningDates(t *testing.T) {
	zone, err := time.LoadLocation("Europe/Helsinki")
	if err != nil {
		t.Fatal(err)
	}
	at := func(d string) time.Time {
		v, err := time.ParseInLocation("2006-01-02 15:04", d, zone)
		if err != nil {
			t.Fatal(err)
		}
		return v
	}
	days := map[string]bool{"2027-01-06": true}
	away := []absence{{at("2026-12-21 05:30"), at("2027-01-06 06:15")}, {at("2027-01-08 10:00"), at("2027-01-08 11:00")}}
	for _, tc := range []struct {
		day, want string
		step      int
	}{
		{"2026-12-25", "2027-01-07", 1}, {"2027-01-09", "2027-01-11", 1}, {"2027-01-10", "2027-01-11", 1}, {"2027-01-08", "2027-01-08", 1}, {"2027-01-06", "2026-12-18", -1}, {"2027-03-28", "2027-03-29", 1},
	} {
		got, err := workday(at(tc.day+" 00:00"), tc.step, days, away)
		if err != nil || got != tc.want {
			t.Errorf("%s: %s %v", tc.day, got, err)
		}
	}
}
