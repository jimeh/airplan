//go:build unix

package airplan

import (
	"context"
	"errors"
	"os"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"
)

// Opening a FIFO for reading waits for a writer, and a conditional write
// would hold the store lock while it waited. Every read of an object file
// opens without waiting and refuses an entry that is not a regular file, as a
// corrupt object that names its path. An unconditional write still replaces
// the entry.
func TestLocalStorageRefusesFIFOWithoutBlocking(t *testing.T) {
	ctx := context.Background()
	store := newTestLocalStorage(t)
	if err := store.putConditionalHeaders(
		ctx, object{Key: "plan.html", Body: []byte("plan")}, "", false,
	); err != nil {
		t.Fatal(err)
	}
	fifo := store.objectFilePath(localObjectPath("plan.html"))
	if err := os.Remove(fifo); err != nil {
		t.Fatal(err)
	}
	if err := syscall.Mkfifo(fifo, 0o600); err != nil {
		t.Skipf("FIFOs are unavailable: %v", err)
	}

	for _, test := range []struct {
		name string
		read func() error
	}{
		{"get", func() error {
			_, err := st(store).getBytes(ctx, "plan.html", 0)
			return err
		}},
		{"metadata", func() error {
			_, _, err := store.objectMetadata(ctx, "plan.html")
			return err
		}},
		{"conditional write", func() error {
			return store.putConditionalHeaders(ctx, object{
				Key: "plan.html", Body: []byte("replacement"),
			}, strings.Repeat("0", 64), false)
		}},
		{"list", func() error {
			_, err := store.listKeys(ctx, "")
			return err
		}},
	} {
		t.Run(test.name, func(t *testing.T) {
			done := make(chan error, 1)
			go func() { done <- test.read() }()
			var err error
			// The deadline only bounds a regression. A blocked open never
			// returns by itself, and a blocked conditional write holds the
			// store lock, so the FIFO's write end is opened, repeatedly and
			// for a bounded time, to release it before the test fails.
			select {
			case err = <-done:
			case <-time.After(10 * time.Second):
				release := time.After(5 * time.Second)
				for {
					writer, openErr := os.OpenFile(fifo, os.O_WRONLY|syscall.O_NONBLOCK, 0)
					if openErr == nil {
						_ = writer.Close()
					}
					select {
					case released := <-done:
						t.Fatalf("%s blocked on a FIFO at the object path (released: %v)",
							test.name, released)
					case <-release:
						t.Fatalf("%s blocked on a FIFO at the object path and could not be released",
							test.name)
					case <-time.After(50 * time.Millisecond):
					}
				}
			}
			if test.name == "list" {
				// The walk refuses the entry by its type before opening it.
				if err == nil || !strings.Contains(err.Error(), strconv.Quote(fifo)) {
					t.Fatalf("list with a FIFO = %v, want an error naming %q", err, fifo)
				}
				return
			}
			if !errors.Is(err, errObjectCorrupt) ||
				!strings.Contains(err.Error(), strconv.Quote(fifo)) {
				t.Fatalf("%s of a FIFO = %v, want errObjectCorrupt naming %q", test.name, err, fifo)
			}
		})
	}

	// A subtest that could not release a blocked write may have left it
	// holding the store lock, and this write would then wait for it.
	if t.Failed() {
		return
	}
	if err := store.putConditionalHeaders(
		ctx, object{Key: "plan.html", Body: []byte("replacement")}, "", false,
	); err != nil {
		t.Fatalf("unconditional write over a FIFO: %v", err)
	}
	got, err := st(store).getBytes(ctx, "plan.html", 0)
	if err != nil || string(got) != "replacement" {
		t.Fatalf("read after the write = %q, %v; want the replacement", got, err)
	}
}
