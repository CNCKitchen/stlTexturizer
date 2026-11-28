/*
 * Copyright (c) 2026 CNCKitchen (Stefan Hermann) and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 */
import { Unzip, UnzipInflate } from 'fflate';

const INPUT_CHUNK_BYTES = 16 * 1024;

export async function readBoundedZip(file, {include, limits}) {
    const { inputBytes, entries, entryBytes, totalBytes } = limits;

    if (file.size > inputBytes) {
        throw new Error('ZIP exceeds the compressed file size limit');
    }

    const result = new Map();
    const seen = new Set();
    let pendingEntries = 0;
    let totalOutputBytes = 0;

    const unzip = new Unzip((entry) => {
        // count every entry, including skipped entries
        if (seen.size >= entries) {
            throw new Error('ZIP contains too many entries');
        }

        // match 3mf handling of archive paths with a leading slash
        const name = entry.name.replace(/^\//, '');
        if (seen.has(name)) {
            throw new Error(`ZIP contains a duplicate entry: ${name}`);
        }
        seen.add(name);

        if (!include(name)) return;

        // size may be unavailable. check is an early rejection
        const remainingBytes = Math.min(entryBytes, totalBytes - totalOutputBytes);
        if (entry.originalSize !== undefined && entry.originalSize > remainingBytes) {
            throw new Error(`ZIP entry exceeds the extraction budget: ${name}`);
        }

        const chunks = [];
        let entryOutputBytes = 0;
        pendingEntries++;

        entry.ondata = (error, chunk, final) => {
            if (error) throw error;

            const nextEntryBytes = entryOutputBytes + chunk.byteLength;
            const nextTotalBytes = totalOutputBytes + chunk.byteLength;

            if (nextEntryBytes > entryBytes) {
                throw new Error(`ZIP entry exceeds the output limit: ${name}`);
            }

            if (nextTotalBytes > totalBytes) {
                throw new Error('ZIP exceeds the total output limit');
            }

            entryOutputBytes = nextEntryBytes;
            totalOutputBytes = nextTotalBytes;
            if (chunk.byteLength > 0) chunks.push(chunk);

            if (final) {
                const bytes = new Uint8Array(entryOutputBytes);
                let offset = 0;
                for (const part of chunks) {
                    bytes.set(part, offset);
                    offset += part.byteLength;
                }
                chunks.length = 0;
                result.set(name, bytes);
                pendingEntries--;
            }
        };

        entry.start();
    });

    // Stored entries work by default. Register the synchronous Deflate decoder so entry callbacks
    // run during push() and errors abort the read
    unzip.register(UnzipInflate);

    for (let offset = 0; offset < file.size; offset += INPUT_CHUNK_BYTES) {
        const end = Math.min(offset + INPUT_CHUNK_BYTES, file.size);
        const chunk = new Uint8Array(await file.slice(offset, end).arrayBuffer());
        
        try {
            unzip.push(chunk, end === file.size);
        } catch (error) {
            console.error('3MF ZIP extraction failed', {
                offset,
                end,
                fileSize: file.size,
                final: end === file.size,
                pendingEntries,
            }, error);
            throw error;
        }
    }

    if (pendingEntries !== 0) {
        throw new Error('ZIP ended before extraction completed');
    }

    return result;
}