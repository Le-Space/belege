// From when on versions written apart are told. Books from before hold years
// of them, settled by everyday work long ago: nobody is asked about those.
// A date in the code, not in the books: every device has the same one and
// none has to write it. The release that brings this sets it to its own day.
export const FORKS_SINCE = '2027-01-02T00:00:00.000Z';

/**
 * The collections where a person's decision can be replaced that way.
 * @type {readonly string[]}
 */
export const FORKS_IN = ['transactions', 'receipts', 'matches'];
