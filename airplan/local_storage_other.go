//go:build !unix

package airplan

// localOpenNonblock is zero where opening a filesystem entry for reading
// cannot wait for a writer, as it can for a FIFO on Unix.
const localOpenNonblock = 0
