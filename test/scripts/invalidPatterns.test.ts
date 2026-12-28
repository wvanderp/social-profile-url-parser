import { describe, expect, it } from 'vitest';
import findInvalidPatterns from '../../scripts/invalidPatterns';

describe('findInvalidPatterns', () => {
    it('reports every pattern that does not compile, also next to a valid one', () => {
        expect(findInvalidPatterns([
            { property: 'P2', urlPatterns: [{ pattern: 'valid' }] },
            { property: 'P3', urlPatterns: [{ pattern: 'broken)' }] },
            { property: 'P4', urlPatterns: [{ pattern: '(broken' }, { pattern: 'valid' }] },
            { property: 'P5', urlPatterns: [{ pattern: '' }] },
            { property: 'P6' },
        ])).toEqual([
            { property: 'P3', pattern: 'broken)' },
            { property: 'P4', pattern: '(broken' },
            { property: 'P5', pattern: '' },
        ]);
    });
});
