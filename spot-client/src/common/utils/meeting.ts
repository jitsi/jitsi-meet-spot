import { parseURIString } from '@jitsi/js-utils/uri';

const ASPECT_RATIO = 16 / 9;

const MIN_HEIGHT = 180;

/**
 * Matches candidate http(s) urls embedded in free text, such as calendar event
 * fields. A candidate is only a url-looking substring; whether it is actually
 * allowed is decided by {@link isUrlOnKnownDomains} on its parsed host.
 */
const CANDIDATE_URL_REGEXP = /https?:\/\/[^\s<>$]+/gi;

/**
 * Normalizes a configured domain entry to a plain lowercase hostname.
 *
 * Historically entries were interpolated into a regular expression, so a few
 * deployments may use wildcard-style prefixes such as {@code *.example.com} or
 * {@code .*example.com}. Subdomains are always allowed (see
 * {@link isUrlOnKnownDomains}), so those prefixes are simply stripped.
 *
 * @param domain - The configured domain entry.
 * @returns The normalized hostname, or an empty string if nothing is left.
 */
function _normalizeDomain(domain: unknown): string {
    if (typeof domain !== 'string') {
        return '';
    }

    return domain
        .trim()
        .toLowerCase()
        .replace(/^(\.\*|\*)?\.?/, '')
        .replace(/\.$/, '');
}

/**
 * Checks whether the host of the given url is one of the known domains, or a
 * subdomain of one of them. Matching is done on the hostname parsed with the
 * WHATWG URL parser (the same parser used to build the meeting frame), so
 * paths, query strings, credentials and the like can never satisfy the check.
 *
 * @param url - The url to check.
 * @param knownDomains - The list of allowed domains. An empty list allows
 * nothing.
 * @returns {boolean}
 */
export function isUrlOnKnownDomains(url: string, knownDomains: string[]): boolean {
    if (typeof url !== 'string' || !Array.isArray(knownDomains) || knownDomains.length === 0) {
        return false;
    }

    let parsed: URL;

    try {
        parsed = new URL(url);
    } catch {
        return false;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return false;
    }

    const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');

    if (!hostname) {
        return false;
    }

    return knownDomains.some(entry => {
        const domain = _normalizeDomain(entry);

        return Boolean(domain) && (hostname === domain || hostname.endsWith(`.${domain}`));
    });
}

/**
 * Extrapolates a url for a meeting from given strings and matching domains.
 *
 * @param fieldsToSearch - The strings from which to attempt to
 * find a meeting url. Will search in order and then stop once a match is found.
 * @param knownDomains - The whitelist of meeting urls which are
 * valid matches.
 * @returns {string|undefined}
 */
export function findWhitelistedMeetingUrl(
        fieldsToSearch: string[],
        knownDomains: string[]
): string | undefined {
    for (const field of fieldsToSearch) {
        if (typeof field !== 'string') {
            continue;
        }

        for (const [ candidate ] of field.matchAll(CANDIDATE_URL_REGEXP)) {
            if (!isUrlOnKnownDomains(candidate, knownDomains)) {
                continue;
            }

            // Exclude static because jitsi meeting events may include urls to
            // the dial in info page, hosted in the static directory.
            if (new URL(candidate).pathname.toLowerCase().includes('/static/')) {
                continue;
            }

            // A meeting url needs a meeting name.
            if (!parseMeetingUrl(candidate).meetingName) {
                continue;
            }

            const url = parseURIString(candidate);

            if (url) {
                const result = url.toString();

                // Guard against any difference between the two url parsers.
                if (isUrlOnKnownDomains(result, knownDomains)) {
                    return result;
                }
            }
        }
    }

    return undefined;
}

/**
 * Checks if a meeting name passes basic name validation.
 *
 * @param meetingName - The meeting name which may or may not be a
 * meeting that can be opened.
 * @returns {boolean}
 */
export function isValidMeetingName(meetingName?: string): boolean {
    // TODO: add some validation of the meeting name.

    // Exclude just the characters which are part of a URL for now. Don't want to go into UTF-8 territory and try
    // to figure out any special characters that may or may not be allowed.
    return Boolean(meetingName && meetingName.indexOf(':') === -1 && meetingName.indexOf('/') === -1);
}

/**
 * Checks if a passed in url can be opened in Spot.
 *
 * @param meetingUrl - The url which may or may not be a url to a jitsi
 * meeting.
 * @param knownDomains - The whitelist of meeting urls which
 * are valid matches. If not provided then all valid meeting urls are considered
 * whitelisted. An empty list allows no url.
 * @returns {boolean}
 */
export function isValidMeetingUrl(meetingUrl: string, knownDomains?: string[]): boolean {
    try {
        const { meetingName } = parseMeetingUrl(meetingUrl);

        if (!meetingName) {
            return false;
        }

        const isValidName = isValidMeetingName(meetingName);

        if (!isValidName) {
            return false;
        }

        // Check the host of this exact url. Searching for an allowed url
        // somewhere inside the string would accept e.g.
        // 'https://evil.example/x https://meet.jit.si/room'.
        return !knownDomains || isUrlOnKnownDomains(meetingUrl, knownDomains);
    } catch {
        return false;
    }
}

/**
 * Parses a meeting url so its parts can be accessed through meeting-related
 * keys. For example: 'https://meet.jit.si/path/meeting' would be returned as:
 * {
 *     host: 'meet.jit.si',
 *     meetingName: 'meeting',
 *     path: '/path'
 * }.
 *
 * @param url - The meeting url to split into its parts.
 * @returns An object with details about the meeting location.
 */
export function parseMeetingUrl(url: string): { host: string; meetingName?: string; path: string; } {
    const { host, pathname } = new URL(url);
    const pathParts = pathname.split('/');
    const meetingName = pathParts.pop();

    return {
        host,
        meetingName,
        path: pathParts.join('/')
    };
}

/**
 * Builds the video constraints and quality objects based on the preferred
 * aspect ratio and resolution.
 *
 * @param preferredResolution - The resolution of choice.
 * @returns {Object}
 */
export const getVideoSettings = (preferredResolution: string | number) => {
    const resolution = Number(preferredResolution);

    return {
        constraints: {
            video: {
                aspectRatio: ASPECT_RATIO,
                height: {
                    ideal: resolution,
                    max: resolution,
                    min: MIN_HEIGHT
                },
                width: {
                    ideal: resolution * ASPECT_RATIO,
                    max: resolution * ASPECT_RATIO,
                    min: MIN_HEIGHT * ASPECT_RATIO
                },
                frameRate: {
                    max: 30,
                    min: 15
                }
            }
        }
    };
};
