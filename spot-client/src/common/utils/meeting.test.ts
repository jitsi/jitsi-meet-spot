import { findWhitelistedMeetingUrl, isUrlOnKnownDomains, isValidMeetingUrl } from './meeting';

describe('meeting utils', () => {
    describe('findWhitelistedMeetingUrl', () => {
        it('returns the first url that matching the known domains', () => {
            const meetingUrl = 'https://beta.meet.jit.si/anymeetingname';
            const fields = [
                'location is in the office',
                `testing meeting url at ${meetingUrl}`,
                'agenda is to talk about work'
            ];
            const knownDomains = [ 'beta.meet.jit.si', 'meet.jit.si', 'any.jitsi.net' ];

            expect(findWhitelistedMeetingUrl(fields, knownDomains)).toEqual(meetingUrl);
        });

        it('handles parent domain corner cases', () => {
            expect(findWhitelistedMeetingUrl(
                [ 'https://alpha.beta.meet.jit.si/m' ],
                [ 'meet.jit.si' ]))
                .toEqual('https://alpha.beta.meet.jit.si/m');

            expect(findWhitelistedMeetingUrl(
                [ 'https://beta.meet.jit.si/m' ],
                [ 'meet.jit.si' ]))
                .toEqual('https://beta.meet.jit.si/m');

            expect(findWhitelistedMeetingUrl(
                [ 'https://meet.jit.si/m' ],
                [ 'meet.jit.si' ]))
                .toEqual('https://meet.jit.si/m');
            expect(findWhitelistedMeetingUrl(
                [ 'https://meet.jit.si/m' ],
                [ 'si' ]))
                .toEqual('https://meet.jit.si/m');

            expect(findWhitelistedMeetingUrl(
                [ 'https://1meet.jit.si/m' ],
                [ 'meet.jit.si' ]))
                .toEqual(undefined);

            expect(findWhitelistedMeetingUrl(
                [ 'https://meet.jit1.si/m' ],
                [ 'meet.jit.si' ]))
                .toEqual(undefined);

            expect(findWhitelistedMeetingUrl(
                [ 'https://meet.jit.si1/m' ],
                [ 'meet.jit.si' ]))
                .toEqual(undefined);
        });

        it('can match vanity urls', () => {
            const meetingUrl = 'https://lenny.jitsi.net/testmeeting';
            const fields = [
                'location is in this url https://meet.jit.si/testing',
                `alternative testing meeting url at ${meetingUrl}`,
                'agenda is to talk about work'
            ];
            const knownDomains = [ 'jitsi.net' ];

            expect(findWhitelistedMeetingUrl(fields, knownDomains)).toEqual(meetingUrl);
        });

        it('excludes any urls with static in the path due to the jitsi dial in info page', () => {
            const meetingUrl = 'https://lenny.jitsi.net/testmeeting';
            const fields = [
                'get dial in numbers here https://lenny.jitsi.net/static/dialin',
                `alternative testing meeting url at ${meetingUrl}`,
                'agenda is to talk about work'
            ];
            const knownDomains = [ '.*jitsi.net' ];

            expect(findWhitelistedMeetingUrl(fields, knownDomains)).toEqual(meetingUrl);
        });

        it('does not match allowed domains appearing outside the host', () => {
            const knownDomains = [ 'meet.jit.si', 'stage.8x8.vc' ];

            expect(findWhitelistedMeetingUrl(
                [ 'https://attacker.example/a.stage.8x8.vc/b./room' ], knownDomains)).toBeUndefined();
            expect(findWhitelistedMeetingUrl(
                [ 'https://attacker.example/?u=https://meet.jit.si/room' ], knownDomains)).toBeUndefined();
            expect(findWhitelistedMeetingUrl(
                [ 'https://meet.jit.si@attacker.example/room' ], knownDomains)).toBeUndefined();
            expect(findWhitelistedMeetingUrl(
                [ 'https://meet.jit.si.attacker.example/room' ], knownDomains)).toBeUndefined();
            expect(findWhitelistedMeetingUrl(
                [ 'https://meetXjit.si/room' ], knownDomains)).toBeUndefined();
        });

        it('matches nothing with an empty domain list', () => {
            expect(findWhitelistedMeetingUrl(
                [ 'https://attacker.example/a.stage.8x8.vc/b./room' ], [])).toBeUndefined();
            expect(findWhitelistedMeetingUrl([ 'https://meet.jit.si/room' ], [])).toBeUndefined();
        });

        it('skips non-matching urls and keeps searching the same field', () => {
            expect(findWhitelistedMeetingUrl(
                [ 'see https://attacker.example/meet.jit.si/x or https://meet.jit.si/room' ],
                [ 'meet.jit.si' ]))
                .toEqual('https://meet.jit.si/room');
        });
    });

    describe('isUrlOnKnownDomains', () => {
        it('matches the exact host and its subdomains', () => {
            expect(isUrlOnKnownDomains('https://8x8.vc/room', [ '8x8.vc' ])).toBe(true);
            expect(isUrlOnKnownDomains('https://stage.8x8.vc/room', [ '8x8.vc' ])).toBe(true);
            expect(isUrlOnKnownDomains('https://STAGE.8x8.VC/room', [ '8x8.vc' ])).toBe(true);
            expect(isUrlOnKnownDomains('https://stage.8x8.vc/room', [ '*.8x8.vc' ])).toBe(true);
        });

        it('does not match other hosts', () => {
            expect(isUrlOnKnownDomains('https://evil8x8.vc/room', [ '8x8.vc' ])).toBe(false);
            expect(isUrlOnKnownDomains('https://attacker.example/a.stage.8x8.vc/b./room', [ '8x8.vc' ]))
                .toBe(false);
            expect(isUrlOnKnownDomains('https://8x8.vc@attacker.example/room', [ '8x8.vc' ])).toBe(false);
            expect(isUrlOnKnownDomains('javascript://8x8.vc/%0aalert(1)', [ '8x8.vc' ])).toBe(false);
            expect(isUrlOnKnownDomains('not a url', [ '8x8.vc' ])).toBe(false);
        });

        it('matches nothing with an empty domain list', () => {
            expect(isUrlOnKnownDomains('https://8x8.vc/room', [])).toBe(false);
            expect(isUrlOnKnownDomains('https://attacker.example/b./room', [])).toBe(false);
        });
    });

    describe('isValidMeetingUrl', () => {
        it('for non-urls returns false', () => {
            expect(isValidMeetingUrl('a meeting name')).toBe(false);
        });

        it('for urls without a meeting name returns false', () => {
            expect(isValidMeetingUrl('https://meet.jit.si')).toBe(false);
        });

        it('for urls without whitelist returns true', () => {
            expect(isValidMeetingUrl('https://meet.jit.si/testname1234')).toBe(true);

        });

        it('for urls matching the whitelist returns true', () => {
            expect(isValidMeetingUrl('https://meet.jit.si/testname1234', [ 'meet.jit.si' ])).toBe(true);
        });

        it('for urls not matching the whitelist returns false', () => {
            expect(isValidMeetingUrl('https://any.jitsi.net/testname1234', [ 'meet.jit.si' ])).toBe(false);
        });

        it('checks the host of the url itself, not urls embedded in it', () => {
            const whitelist = [ 'meet.jit.si', 'stage.8x8.vc' ];

            expect(isValidMeetingUrl('https://attacker.example/a.stage.8x8.vc/b./room', whitelist)).toBe(false);
            expect(isValidMeetingUrl('https://attacker.example/x https://meet.jit.si/room', whitelist)).toBe(false);
            expect(isValidMeetingUrl('https://meetXjit.si/room', whitelist)).toBe(false);
        });

        it('for an empty whitelist returns false', () => {
            expect(isValidMeetingUrl('https://meet.jit.si/testname1234', [])).toBe(false);
        });
    });
});
