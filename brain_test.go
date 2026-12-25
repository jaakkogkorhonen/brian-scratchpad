package main

import (
	"context"
	"os"
	"testing"
	"time"
)

// Read a real, explicitly selected task without mutating that task or logging its contents.
func TestLocalBrainResume(t *testing.T) {
	bin, task := os.Getenv("TEST_BRAIN_BIN"), os.Getenv("TEST_BRAIN_TASK")
	if task == "" || bin == "" {
		t.Skip("select an existing task with TEST_BRAIN_TASK and TEST_BRAIN_BIN")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	reply, code := brainCall(ctx, bin, task, "resume", brainMap{}, true)
	if code != 0 || reply.Version == "" {
		t.Fatalf("resume failed with code %d", code)
	}
	for _, r := range reply.Data.Records {
		if r.Task == task && r.Event == reply.Version && r.Next != "" {
			return
		}
	}
	t.Fatal("no current checkpoint with next action")
}
