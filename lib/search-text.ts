// The same two limits as a search of Ferrobase
const MAX_TERMS = 16
const MAX_BYTES = 256

// A mark is a part of its letter: an accent can come as a character of its own
const TERM = /[\p{L}\p{M}\p{N}]+/gu

const encoder = new TextEncoder()
const bytesOf = (text: string) => encoder.encode(text).length

function cutToBytes(word: string) {
    let cut = ''
    for (const character of word) {
        if (bytesOf(cut + character) > MAX_BYTES) break
        cut += character
    }
    return cut
}

/**
 * The text for the search: each run of letters and digits is a term of its own, at most 16 terms and 256 bytes. No sign
 * stays, because with an `@` in a term the server looks for its words side by side.
 */
export function searchTextOf(typed: string): string {
    let text = ''
    for (const word of (typed.match(TERM) ?? []).slice(0, MAX_TERMS)) {
        const term = cutToBytes(word)
        const next = text === '' ? term : `${text} ${term}`
        if (bytesOf(next) > MAX_BYTES) break
        text = next
    }
    return text
}
