# Heights from a surface (TASKS.csv #5543): texts to shorten first

Agreed by Main 2026-12-23 with changes to 11 and 24, written in below. Proposed the same day (side 2), before any translation. The new control adds about 85 words, and the Modelling area had 8 to spare. These changes make room. Meaning is kept; where a
clause is dropped, it repeated the setting beside it or explained a detail that does not change what to do.

1. 64 -> 43 words
   - Old: No plane: the {n} samples at or above {cutoff} {unit} lie on {dip}° towards {dir}°, but that is the shape of the drilling: all {all} samples, grade ignored, lie on {adip}° towards {adir}° ({ang}° away; random draws of as many reach {draw}°), and {k} of the {h} holes run within 30° of it, so cannot test its dip. The search is a sphere of the same volume; for a plane, choose a structural trend (Model settings).
   - New: No plane: the {n} samples at or above {cutoff} {unit} lie on {dip}° towards {dir}°, but that is the shape of the drilling: all {all} samples lie {ang}° from it, and {k} of {h} holes run within 30° of it. The search is a sphere; for a plane, choose a structural trend.

2. 20 -> 12 words
   - Old: Isotropic: the search is a sphere, no structural trend is chosen for block estimation (Model settings › Structural trends › Used by).
   - New: The search is a sphere: no structural trend is chosen (Model settings).

3. 17 -> 9 words
   - Old: Search radius {r} m: 2.5 times the {m} m typical spacing, so a block between two holes reaches both.
   - New: Search radius {r} m: 2.5 times the {m} m hole spacing.

4. 16 -> 10 words
   - Old: Search radius {r} m: 2.5 times the sample spacing ({m} m to the nearest sample of another hole).
   - New: Search radius {r} m: 2.5 times the {m} m between holes' samples.

5. 29 -> 23 words
   - Old: No plane: {n} samples at or above {cutoff} {unit} from {holes} holes, and a plane needs 30 from 4 holes in one drilled area, not along a line. The search is a sphere.
   - New: No plane: it needs 30 samples at or above {cutoff} {unit} from 4 holes, not along a line; here {n} from {holes}. The search is a sphere.

6. 33 -> 22 words
   - Old: One range in every direction (isotropic). For an anisotropic variogram, choose a structural trend (3D Modelling → Model settings → Structural trends): the range then runs along its major axis, shorter across by its ratios.
   - New: One range in every direction. With a structural trend (Model settings) it runs along the major axis, shorter across by its ratios.

7. 59 -> 46 words
   - Old: No block has samples from {k} holes within {r} m: the nearest drill sites are {near} m apart and most are {median} m or more from the next, like separate prospects, so a block between them has no support. Set a radius of about {need} m, or Min distinct holes to 1 (single-hole blocks are flagged), or estimate one prospect in its own area.
   - New: No block has samples from {k} holes within {r} m: the nearest drill sites are {near} m apart, most {median} m or more, like separate prospects. Set a radius of about {need} m, or Min distinct holes to 1 (single-hole blocks are flagged), or estimate one prospect in its own area.

8. 47 -> 36 words
   - Old: Moving least squares fits a linear trend through each block's samples, and {pct}% of these blocks lie beyond the holes, where the trend keeps rising or falling past the data and can lift the mean well above the samples'. Inverse distance or kriging stay nearer the samples there.
   - New: {pct}% of these blocks lie beyond the holes, where moving least squares keeps rising or falling past the data and can lift the mean well above the samples'. Inverse distance or kriging stay nearer the samples there.

9. 43 -> 38 words
   - Old: A block is estimated only if at least this many different holes lie within its search radius; holes of one pad count once where their samples lie close together. With 1, one intercept fills a whole search sphere; two or three is usual.
   - New: A block needs samples from this many holes within its search radius; holes of one pad count once where their samples lie close together. With 1, one intercept fills a whole search sphere; two or three is usual.

10. 40 -> 32 words
   - Old: {dominatedCells} of the estimated blocks ({v}%) use samples from two or more holes, but one hole carries at least 95% of the weight — in effect a single-hole estimate. Read their grade as that hole's: raising Min distinct holes does not change it.
   - New: {dominatedCells} of the estimated blocks ({v}%) use two or more holes, but one carries at least 95% of the weight: in effect a single-hole estimate. Raising Min distinct holes does not change it.

11. 42 -> 35 words
   - Old: How many blocks the grid may have. More allows smaller blocks, at a cost in time, memory (about 0.9 GB for 2 million blocks) and project-file size. Block models stop at 2 million; the grade shell goes higher. Remembered on this computer.
   - New: The most blocks the grid may have. More allows smaller blocks, at a cost in time, memory (about 0.9 GB for 2 million) and project-file size. Block models: at most 2 million. Remembered on this computer.

12. 32 -> 26 words
   - Old: Rebuild the unit volume at {c} m, or estimate in {b} m blocks: "{name}" was counted in {b} m blocks, so its boundary steps every {b} m and {c} m blocks place the contact no closer than {b} m.
   - New: Rebuild the unit volume at {c} m, or estimate in {b} m blocks: "{name}" was counted in {b} m blocks, so {c} m blocks place its contact no closer than {b} m.

13. 37 -> 25 words
   - Old: The matched model's grid has more blocks in reach than the budget, and its block size is fixed: match a coarser model, shorten the search radius, or use 'Fit to the drilling' with a cell that fits.
   - New: The matched model has more blocks in reach than the budget: match a coarser model, shorten the search radius, or use 'Fit to the drilling'.

14. 42 -> 35 words
   - Old: Fit to the drilling: the box of the assayed holes plus padding. Match: another model's cell size and origin, so the blocks line up for comparing or merging. Origin: the cell size above, on block corners at a typed E / N / RL.
   - New: Fit to the drilling: the box of the assayed holes plus padding. Match: another model's cell size and origin, for comparing or merging. Origin: the cell size above, from a typed E / N / RL corner.

15. 36 -> 28 words
   - Old: The share of a composite that must be assayed (not missing core) for it to be used. A used composite weighs its assayed length: at the 50% default, a half-assayed one counts as half a sample.
   - New: The share of a composite that must be assayed for it to be used. It then weighs its assayed length: a half-assayed one counts as half a sample.

16. 21 -> 17 words
   - Old: Import hole lengths or survey records first: no loaded collar has a length or survey, so the grid has no depth.
   - New: No loaded collar has a length or survey, so the grid has no depth: import them first.

17. 23 -> 17 words
   - Old: Import hole lengths or survey data first: none of the {collars} loaded collar(s) has a length or survey, so the grid has no depth.
   - New: No loaded collar has a length or survey, so the grid has no depth: import them first.

18. 29 -> 16 words
   - Old: All {n} readings were left out: every composite they fell in was under the minimum coverage ({c} %). Lower the minimum coverage, or untick compositing to estimate the readings as they are.
   - New: All {n} readings were left out, in composites under the minimum coverage ({c} %). Lower it, or untick compositing.

19. 30 -> 18 words
   - Old: Choose a layer with one value per depth: {p}% of this layer's intervals overlap another in the same hole, so a composite's domain among them is arbitrary (the first by depth).
   - New: {p}% of this layer's intervals overlap another in the same hole: choose a layer with one value per depth.

20. 27 -> 21 words
   - Old: Each block takes the domain of its nearest composite and sees only composites of that domain. Blocks whose nearest composite has no logged domain are left un-estimated.
   - New: Each block takes its nearest composite's domain and sees only that domain. If none is logged there, it is left un-estimated.

21. 28 -> 15 words
   - Old: Tick the box above to restrict the search too: a domain alone only keeps composites from spanning two domains; {shape} still searches all the data, across contacts and faults.
   - New: Tick the box above to restrict the search too: {shape} still searches across contacts and faults.

22. 32 -> 26 words
   - Old: Nearest neighbour reruns the same grid, search and domains with each block's closest composite; its mean is declustered. Block means count only blocks both models filled; grey ticks mark slices with composites.
   - New: Nearest neighbour gives each block its closest composite; its mean is declustered. Block means count only blocks both models filled; grey ticks mark slices with composites.

23. 32 -> 26 words
   - Old: Nearest neighbour reruns the same grid, search and domains with each block's closest sample; its mean is declustered. Block means count only blocks both models filled; grey ticks mark slices with samples.
   - New: Nearest neighbour gives each block its closest sample; its mean is declustered. Block means count only blocks both models filled; grey ticks mark slices with samples.

24. 14 -> 8 words
   - Old: Measures up and down from here. Keep Sea level for flat or thick bodies.
   - New: Keep Sea level for level or thick bodies.

25. 11 -> 9 words
   - Old: {p}% of the blocks have no height: the volume is too small.
   - New: No height for {p}% of the blocks: volume too small.

26. 24 -> 20 words
   - Old: Set a search radius (50 m is the default): with none, all {totalBlocksPreview} blocks use every sample, however far, and the run can take minutes.
   - New: Set a search radius (default 50 m): with none, all {totalBlocksPreview} blocks use every sample, and the run can take minutes.

27. 18 -> 14 words
   - Old: {collarsWithoutDepth} of {collars} collar(s) have no recorded length and no survey record — they contribute nothing to the grid's depth extent.
   - New: {collarsWithoutDepth} of {collars} collar(s) have no length or survey, and add nothing to the grid's depth.

28. 25 -> 21 words
   - Old: The grid is the string's box within the drilling; blocks centred outside the string are dropped after the run. Every sample still informs the estimate.
   - New: The grid is the string's box within the drilling; blocks centred outside it are dropped. Every sample still informs the estimate.

29. 17 -> 7 words
   - Old: The grid takes {name}'s blocks and its extent, so every estimated block is one of its blocks.
   - New: The grid takes {name}'s blocks and extent.
