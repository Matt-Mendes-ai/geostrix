// TASKS.csv #5893 — the settings and figures a surface keeps, as its details show them: 'Samples Inside {"inside":110,"of":193}' and 'Volume Withheld false' were
// the keys and values of the project file. A key is shown only when it has a name here; every one of them is still saved and exported (lib/meshExport.js).
// key|name|kind. No kind: a number, yes or no, or text of the project (a name) as it is. The kinds are in lib/paramRows.js.
const TABLE = `
tool|Tool|tool
target|Code
sourceLayer|Layer|word
layer|Layer
mapLayer|Map layer
element|Element
cutoff|Cut-off
cutoffGrade|Cut-off
breakEvenGrade|Break-even grade
unit|Unit|unit
gradeUnit|Unit|unit
property|Property
blockModel|Block model
model|Model|word
domain|Domain
modelArea|Area|area
sourcePoints|Contact points
orientations|Orientations
unitAbove|Unit above
relation|Unit relationship|word
contactsWithoutSurface|Contacts with no surface|of
clusteredContactsSmoothed|Contacts smoothed|of
picksNearContacts|Structure picks used|of
surfaceMapContact|Map contact|units
limitedToContacts|Kept near contacts (m)|margin
resolution|Model grid (cells)|size
blockCellM|Cell size (m)|size
cellSizeM|Cell size (m)|size
cellHeightM|Cell height (m)
cellM|Cell size (m)|size
blockM|Cell size (m)|size
blockSizeM|Cell size (m)|size
gridCellM|Cell size (m)|size
designCellM|Cell size (m)
latticeSpacingM|Cell size (m)|size
columnM|Cell size (m)|size
searchRadiusM|Search radius (m)
searchEllipsoidM|Search ellipsoid (m)|size
flatSearch|Search ellipsoid (m)|flat
anisotropy|Trend|trend
trend|Trend|trend
searchTrend|Trend|trend
searchEllipsoid|Search ellipsoid|trend
searchPlanes|Search planes|planes
searchAlong|Along|name
holesInOre|Holes in ore
gempyCO|GemPy covariance at lag zero (c_o)
gempyRange|GemPy potential-field range
gempyRangeDefault|GemPy default range
gempyRangeMultiplier|Range multiplier
engineDtype|Engine precision|precision
surfaceDetail|Surface detail (octree level)
extent|Model extent|extent
method|Method|word
closure|Envelope|word
shellMode|Shell|word
startingRangeM|Starting range (m)
includeQAQC|QA/QC samples
blastHoles|Blast holes
compositeLengthM|Composite length (m)
capValue|Top cut
minHoles|Minimum holes
samplePoints|Samples
alteredSamplePoints|Altered samples
samplesInside|Samples inside|of
samplesAtOrAbove|Samples inside|of
interceptsInside|Intercepts inside|hits
interceptsReached|Intercepts reached
interceptsLogged|Intercepts logged
intensityFloor|Only where|floor
pointReadings|Only where|floor
interceptSet|Intercept set|name
coreHoles|Core readings
coreCodes|Core codes
barrenHoles|Barren holes
holesCutTwice|Holes cutting it twice
wasteInsideM3|Waste inside
wasteBandHoles|Holes with waste bands
cellsEstimated|Cells estimated
singleHoleCells|Cells from one hole
cellsInRange|Cells in range
cellVolumeM3|Cell volume (m³)
compositesInShell|Composites inside|of
meanGradeInShell|Mean grade
meanGrade|Mean grade
grade|Grade
oreGrade|Ore grade
reachLimitM|Reach limit (m)
reachLimit|Reach limit (m)|reach
reachCutBetween|Cut away between holes|share
beyondDrilling|Beyond the drilling|share
farFromLogs|Far from logs|share
extrapolatedPct|Extrapolated (%)
stoppedByTimeBudget|Stopped by the time limit
levelPct|Level (%)
volumeM3|Volume (m³)|volume
surfaceVolumeM3|Volume (m³)
unitVolumeM3|Unit volume (m³)
volumeWithheld|Volume withheld
volumeWithheldFrom|Withheld from
tonnes|Tonnes
density|Density (t/m³)
bodies|Bodies
bodiesInRange|Bodies
components|Bodies
bodiesRemoved|Bodies removed|bodies
closed|Closed
largestBodyOnly|Largest body only
rangeLow|From
rangeHigh|To
rangeInUseM|Range in use (m)|axes
blocksWithinM|Blocks within (m of a sample)
quality|Quality|word
simulations|Simulations
contacts|Contacts
composites|Composites
sampleIntervals|Intervals
intervals|Intervals
exclude_values|Left out
leftOut|Left out
dip|Dip (°)|dip
dipDir|Dip direction (°)
dipAzimuth|Dip direction (°)
pitch|Pitch (°)
ratios|Ratios|size
intercepts|Intercepts
picks|Picks
sectionLines|Section lines
sections|Sections
mapContacts|Map contacts
mapLines|Map lines
points|Points
marginM|Margin (m)
looRmsM|Typical miss (m)
looMaxM|Worst miss (m)
contactFit|Typical miss (m)|fit
contactResidualRmsM|Typical miss (m)
contactResidualMaxM|Worst miss (m)
trueThicknessM|True thickness (m)|range
trueThicknessMinM|Least true thickness (m)
trueThicknessMeanM|Mean true thickness (m)
trueThicknessMaxM|Greatest true thickness (m)
hangingwall|Hangingwall
footwall|Footwall
faultEvidence|Fault evidence|evidence
faultOffsets|Moved by faults|names
endedOnFaults|Ended on faults
fault|Fault
truncatedBy|Cut by|cutters
cutter|Cut by
clippedToTopography|Cut at the terrain|cut
cutAtTopography|Cut at the terrain|cut
cutAtGround|Cut at the terrain
groundUsed|Ground|ground
cutAtTerrain|Cut at the terrain
clippedToDomain|Cut to the domain
boundary|Boundary
operation|Operation|word
source|Source
sourceFile|File
derivedFrom|Made from
from|Made from
keptFrom|Made from
keptAt|Kept
distanceM|Distance (m)
distance|Distance (m)
cutM3|Cut (m³)
fillM3|Fill (m³)
removedM3|Removed (m³)
depthM|Depth (m)
depthBelowOutcropM|Depth (m)
maxDepthM|Depth (m)
lengthM|Length (m)
sectionAreaM2|Section area (m²)
footprint|Footprint
footprintAreaM2|Footprint area (m²)
crestZ|Crest elevation (m)
crestRL|Crest elevation (m)
floorRL|Floor elevation (m)
levelRL|Level elevation (m)
maxHeightM|Height (m)
reposeDeg|Angle of repose (°)
swell|Swell
looseVolumeM3|Loose volume (m³)
looseTonnes|Loose tonnes
profile|Profile (m)|profile
strings|Strings
pit|Pit
pitArea|Area
currency|Currency
revenueFactor|Revenue factor
oreTonnes|Ore (t)
wasteTonnes|Waste (t)
stripRatio|Strip ratio
containedMetal|Contained metal|metal
undiscountedMargin|Margin, not discounted
npv|NPV
discountPct|Discount rate (%)
yearsToMine|Years
oreExtrapolatedShare|Ore extrapolated|share
oreSingleHoleShare|Ore from one hole|share
interRampDeg|Inter-ramp angle (°)
wallAnglesDeg|Wall angles (°)|range
wallDipDeg|Wall dip (°)
minWidthM|Minimum width (m)
minLengthM|Minimum length (m)
skinM|Dilution skin (m)
coverageDistanceM|Distance from holes (m)
drilledHoles|Drilled holes
plannedHolesCounted|Planned holes
zones|Zones
realisations|Realizations
spreadMedianM|Median spread (m)
spreadP90M|P90 spread (m)
spreadMaxM|Largest spread (m)
pointSigmaM|Position error (m)
orientationSigmaDeg|Orientation error (°)
field|Field
polygons|Polygons
newHoles|New holes
newComposites|New composites
probability|Probability
sampleSpacingM|Sample spacing (m)
holeSpacingM|Hole spacing (m)
manualEditCount|Edits by hand
lastManualEditAt|Last edit
caution|Caution|caution
triangles|Triangles
vertices|Vertices`;
export const NAMES = new Map(TABLE.trim().split("\n").map((l) => { const [key, name, kind = null] = l.split("|"); return [key, { name, kind }]; }));

// words the app stores in English -> as they are shown
export const WORDS = {
  erode: "Erode", onlap: "Onlap", artificial: "Closed by the search wall", natural: "Closed naturally", tight: "Tight", envelope: "Envelope", "envelope and tight": "Envelope and tight",
  idw2: "Inverse distance", ok: "Ordinary kriging", union: "Union", intersection: "Intersection", difference: "Difference", stationary: "Stationary", deep: "Fold-following", "collar surface": "Collar surface",
  Lithology: "Lithology", Alteration: "Alteration", Veins: "Veins", Weathering: "Weathering", "Modelling codes": "Modelling codes", // the logs the app names itself
  "deep (fold-following)": "Fold-following",
};
// #6111: the ground a run cut its air with (collarHandOff.js groundRecord)
export const GROUND = { terrain: "Terrain", gap: "no terrain", collars: "Collars", typed: "typed", none: "No ground", underground: "Underground" };
// the tool a surface was made with, by how its record starts
export const TOOLS = [["implicit surface", "Implicit surface"], ["stratigraphic stack (layer-cake)", "Stratigraphic stack (layer-cake)"], ["stratigraphic stack", "Stratigraphic stack"], /* #6001 */ ["numeric grade shell", "Grade shell"], ["alteration halo", "Alteration halo"], ["unit body", "Closed body"], ["vein solid", "Vein solid"], ["vein/dyke", "Vein / dyke"],
  ["explicit surface", "Explicit surface"], ["triangulated points", "Explicit surface"], ["conceptual pit shell", "Pit shell"], ["benched pit design", "Pit design"], ["stope outlines", "Stopes"], ["dump / stockpile", "Dump / stockpile"],
  ["development opening", "Development"], ["solid from design strings", "Solid from strings"], ["Faults pane", "Faults"], ["fault block split", "Faults"], ["undrilled zones", "Undrilled zones"], ["offset copy", "Offset copy"], ["intrusion body", "Intrusion"],
  ["imported solid", "Imported solid"], ["domain update", "Domain update"], ["shell of a block model", "Shell of a block model"], ["unit volume from the implicit model", "Unit volume"], ["sensitivity", "Sensitivity runs"], ["geoML", "geoML"],
  ["solid clipped by a surface", "Solid cut by a surface"], ["boolean of two solids", "Two solids combined"], ["cut by ground merge", "Joined to the ground"], ["ground merge", "Joined to the ground"], ["distance trim", "Cut at a distance"], ["surface clipped to a boundary", "Cut to a boundary"],
  ["surface map dip projection", "Surface from map dips"], ["surface through the ore", "Through the ore"]];
export const CAUTION = "Conceptual: not a Mineral Reserve or Resource.";
