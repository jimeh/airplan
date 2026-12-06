//go:build unix

package airplan

import "syscall"

// localOpenNonblock is added to the flags of every object file open. Opening a
// FIFO for reading otherwise waits for a writer; with it the open returns at
// once, so the store can see that the entry is not a regular file. It has no
// effect on reads from a regular file.
const localOpenNonblock = syscall.O_NONBLOCK
