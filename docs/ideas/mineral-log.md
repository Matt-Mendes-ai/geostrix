# Mineral log from a core scanner (TASKS.csv #5677): design note

Written 2026-12-24. Nothing is built. The second half of a user's request (#5634): draw how much of each mineral a core scanner found, down the
hole, beside the lithology. Checked against one public scanner table, kept outside the repository.

## What such a table looks like

- One row about every centimetre: some 40,000 rows for 300 m. Dozens of mineral columns, nearly all zero in any row.
- **No hole name** anywhere in the table.
- From and to are rounded, so many rows have equal from and to, and several rows can share one depth.
- Long headers: the mineral, then the scanner's sensor and method in brackets.
- Columns that are no minerals: no feature, not in the library, noisy, masked, dark, tray, marker.
- **The numbers are not per cent of the rock.** Each reading names one or two minerals whose shares add up to 1, or none, and then the row is
  all zeros. In the table I checked, most readings name none: a mean that ignores them would overstate every mineral.
- One table per sensor. Each sees different minerals, so two tables are never added together.

## Recognizing it

A depth column and at least five number columns whose values lie in 0–1 (or 0–100), adding up to 1 (or 100) or to 0 in nearly every row, and either
a bracketed method in the headers or one of the "no mineral" names above. Assays, density logs and spectra do not fit this.

Two ways in, one dialog:

- **Import data**: the table is offered as a "Mineral log".
- **Import data > Spectra** (#5634) is learning to refuse such a file with "Mineral results, not spectra". That message then gets one button,
  **Import as mineral log**, which opens this dialog with the same file. Until then it only refuses.

A table with sample numbers and no depths is refused in words: "No depths in this table."

## The dialog

1. **Hole.** If the table names none: a list of the project's holes, nothing chosen, and no import until one is. The file's name is shown but never
   used to choose. Several files: one hole each.
2. **Minerals.** Ticked by the share of readings they appear in. The commonest eight start ticked; the rest go to **Other minerals**, so nothing
   disappears. Columns that are no minerals are listed in a fold and counted as **No mineral**.
3. **Average over**: 1 m to start with (0.5, 2, 5, or a length typed). Under it: "300 lengths, about 140 readings each."

## Averaging

- A reading belongs to the length that holds its middle, so equal from and to is no problem.
- Value = the sum of a mineral's shares ÷ **all** readings in that length, the ones with no mineral included. So the minerals, Other minerals and
  No mineral add up to 100 %.
- A length with fewer than half the hole's usual number of readings keeps its value and is marked "few readings". One with none stays a gap.
- The words: **"% of readings"**, never "%" alone and never "abundance". The layer's note says: "Mean of 41 readings a metre from <file>".
- The dominant mineral is the largest one; "No mineral" where none reaches 5 % of the readings.

**Below the hole's end.** Readings past the collar's length are left out and counted ("120 readings below the hole's end left out"). Above 5 %,
the import stops and asks whether the hole is right, or the depths are in feet. With no length, it says it could not check.

## How it is stored

**Only the averages, as an ordinary custom interval layer** named after the file: hole, from, to, the dominant mineral as its code, one number field per
kept mineral, Other minerals, No mineral, and the number of readings. The readings stay in the user's file; averaging over another length reads it again.

Measured on the test table at 1 m: about 50 kB a sensor for 300 m of core, against 2.5 to 6 MB of file. A hundred such holes: about 5 MB.
At 0.5 m, up to twice that.

Why not keep the readings (the lessons of #5648 and of side 3's review of #5634):

- An ordinary layer already has save, recovery, undo, hole renaming and deletion, and opens in older versions. Spectra needed each of those
  done by hand, and an older version cannot rename a hole inside data it does not know.
- One object per reading, 40,000 a hole, would make a large project heavy.

The file is read in a worker, line by line, straight into the averages, so the readings are never all in memory.

The layer never touches the logged Lithology, Alteration or Mineralization layers. Importing the same file again offers to replace its own layer.

## How it is drawn

| Where | First version | Later |
|---|---|---|
| Strip log | A new **stacked track**: one bar per length, 100 % wide, a colour per mineral, Other in light grey, No mineral left white. Hover lists the shares and the number of readings | |
| Hole log sheet in Layout | The same track, with its colour key | Several holes side by side |
| 3D View | Colour by dominant mineral, or by one mineral's % with a ramp. Custom layers do both today | Slices by mineral (#3990), which today is only for the Mineralization layer |

The stacked track is the only new drawing: today a colour column shows one code per interval. It can also serve logs whose components add up to
100 (#3052). A mineral keeps its colour in every table and hole.

## What we do not promise

- Not the per cent of a mineral in the rock, by weight or volume. It is how often the scanner named it.
- Nothing about minerals that sensor cannot see. A short-wave sensor hardly sees quartz, feldspar or sulphides, so a white "No mineral" stretch
  may be full of them.
- No check of the scanner's own identification. We draw what the file says.
- Not a grade. Estimation already offers the number fields of any custom layer, so it will offer these too; the unit "% of readings" goes with
  the model.
- One maker's layout has been tried, on one hole. Others may be refused until we see a file.

## Size

| Phase | What | Estimate |
|---|---|---|
| 1 | Recognize, dialog, averaging in a worker, the layer, the door from Spectra, Help, four languages | 1 session |
| 2 | Stacked track in the strip log and Hole log sheet, with its key | 1 session |
| 3 | Slices in 3D for this layer, several holes side by side | 1 session, only if asked for |

Phase 1 alone gives 3D colours and a dominant-mineral column in the strip log. All of it loads on use: about 1 kB at startup. It should follow the
merge of #5634. The estimates are judgement, not measured.

## Questions for Matt

1. **The number:** "% of readings", with the readings that name no mineral counted (my choice)? Leaving them out gives
   larger numbers that look like a composition.
2. **Usual length:** is 1 m right for your work, or should it follow the assay intervals, so that minerals and grades line up?
3. **Readings themselves:** is it enough that they stay in the user's file (my choice), knowing the project alone cannot be averaged again?
4. **Phase 3:** wait until a user asks (my choice), or include the 3D slices from the start?
