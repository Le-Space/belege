# @le-space/interest

Simple interest on a running balance, line by line: for a loan account whose balance changes with every payout and repayment, the interest of every span between two changes – so each line can be checked with a pocket calculator.

It computes what was agreed. Which rate, which day count and whether the day of a payout bears interest is for the two sides and their tax adviser to decide; nothing is assumed, and this is not tax or legal advice.

## One call

```js
import { interestLines } from '@le-space/interest';

const result = interestLines({
	// Money that came (positive) and money that went back (negative), in cents.
	movements: [
		{ date: '2026-03-10', cents: 150000 }, // Erika Mustermann lends 1.500,00 €
		{ date: '2026-05-02', cents: 60000 },
		{ date: '2026-07-15', cents: -100000 }, // 1.000,00 € paid back
		{ date: '2026-09-20', cents: -30000 }
	],
	// Each rate holds from its day on; a changed rate is a second entry.
	rates: [{ from: '2026-01-01', percent: '3' }],
	from: '2026-01-01',
	to: '2026-12-31',
	dayCount: 'act/act',
	dayOfChange: 'excluded'
});
```

| from       | to         | days | balance    | rate | interest |
| ---------- | ---------- | ---- | ---------- | ---- | -------- |
| 2026-01-01 | 2026-03-10 | 69   | 0,00 €     | 3 %  | 0,00 €   |
| 2026-03-11 | 2026-05-02 | 53   | 1.500,00 € | 3 %  | 6,53 €   |
| 2026-05-03 | 2026-07-15 | 74   | 2.100,00 € | 3 %  | 12,77 €  |
| 2026-07-16 | 2026-09-20 | 67   | 1.100,00 € | 3 %  | 6,06 €   |
| 2026-09-21 | 2026-12-31 | 102  | 800,00 €   | 3 %  | 6,71 €   |

`result.lines` holds these lines (`from`, `to`, `days`, `basis`, `balanceCents`, `percent`, `interestCents`), `result.interestCents` their sum (3207), `result.closingCents` the balance at the end (80000), `result.openingCents` the balance that bears interest on the first day.

A line's interest is `balance × rate × days / basis`, rounded to the cent, half away from zero; the sum is the sum of the lines. Movements before `from` make the opening balance; `openingCents` adds a balance from before the first movement handed in.

## What you hand in

- **`dayCount`**
  - `'act/act'`: the real days, over 365 or 366 by the year. A span across New Year is two lines.
  - `'act/365'`: the real days over 365.
  - `'30/360'`: every month 30 days, the year 360 – the German commercial method: the 31st and February's last day count as the 30th.
- **`dayOfChange`**
  - `'excluded'`: a movement changes the balance from the next day on. The day money comes bears no interest yet, the day it goes back still does (§ 187 Abs. 1 BGB).
  - `'included'`: a movement changes the balance on its own day.
- **`rates`**: `{ from, percent }`, the rate per year as a decimal string (`'3'`, `'2.5'`, up to six decimals). A rate of `'0'` is a rate (an interest-free loan, said so).

## What it never does

- **No rate, no interest.** A span no rate holds for has `percent: null` and `interestCents: null`, and `result.missingRate` is true when such a span has a balance above zero. A rate is never assumed.
- **No compounding.** Interest is never added to the balance here. To capitalise a year's interest, hand it in as a movement of the next year.
- **No interest on a balance of zero or below** (more paid back than lent): the line stands with 0.
- No clock, no network, no floating point for money: integers and `BigInt`.

Also exported: `interestDays(from, to, dayCount)`, `lineInterest(balanceCents, percent, days, basis)`, `addDays`, `isLeapYear`, `DAY_COUNTS`.

## Licence

AGPL-3.0-or-later.
