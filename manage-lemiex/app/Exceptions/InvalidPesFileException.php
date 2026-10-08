<?php

namespace App\Exceptions;

use Exception;

/**
 * Thrown when a file supplied in a PES field is not a real PES design file
 * (e.g. an EMB file, an image, or a Google Drive error page). Such a file must
 * never be stored as .pes: the DST converter would parse it into a garbage
 * stitch count and the order would be priced on it.
 */
class InvalidPesFileException extends Exception
{
}
