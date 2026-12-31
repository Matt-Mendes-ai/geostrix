# Arabic labels no reader has checked

Written with the app, not yet read by an Arabic speaker. When one has been read, correct it in `src/locales/ar.json` if needed and
take its row out of this list. `test/arabicLabelsToRead5779.test.mjs` fails if a row and the file differ.

## Geochem windows (TASKS.csv #5779, group 15)

| English | Arabic | Where |
| --- | --- | --- |
| `Fine-tune… (snapping, streams, geology)` | ضبط دقيق… (الالتقاط، المجاري، الجيولوجيا) | Stream catchments, the fold |
| `Anomalous` | شاذة | Stream catchments, a figure above the table |
| `Couldn't rank the sites.` | تعذر ترتيب المواقع. | Stream catchments, when the ranking fails |
| `Scored` | المقيَّمة | Anomaly score, a figure above the result |
| `Above the line` | فوق الحد | Anomaly score, a figure above the result |
| `With no anomalies, about 2.5 % lie above the line.` | من دون شذوذات يقع نحو 2.5 % فوق الحد. | Anomaly score, the line under the figures |
| `Most unusual samples come here.` | تظهر هنا أكثر العينات شذوذًا. | Anomaly score, before the first run |
| `Choices changed. Run again.` | تغيّرت الاختيارات. أعد التشغيل. | Anomaly score and Domains, over an out-of-date result |
| `Enriched` | مُثرى | Geochemical domains, a table column |
| `Map at least one code.` | اربط رمزًا واحدًا على الأقل. | AI / CCPI, why Classify waits |
| ` {n} sample(s) miss one of {list}.` | {n} عينة ينقصها أحد العناصر {list}. | Geochem, why nothing was classified |
| `Nothing was classified: the {v} layer is kept.{detail}` | لم يُصنَّف شيء: أُبقيت طبقة {v}.{detail} | Geochem, a classifier that classified nothing |
| `Nothing was classified.{detail}` | لم يُصنَّف شيء.{detail} | Geochem, a classifier that classified nothing |
| `Tick at least one code.` | حدّد رمزًا واحدًا على الأقل. | AI / CCPI, why Classify waits |

## Maps side panels (TASKS.csv #5779, group 11)

| English | Arabic | Where |
| --- | --- | --- |
| `Local grid, tied` | شبكة محلية مربوطة | Project CRS, under its name |
| `Local grid, not tied to a CRS` | شبكة محلية غير مربوطة بنظام إحداثيات | Project CRS, under its name |
| `Local grid's name` | اسم الشبكة المحلية | Local mine grid |
| `RL datum (m)` | مرجع المنسوب (م) | Local mine grid |
| `North, east of true (°)` | الشمال، شرق الحقيقي (°) | Local mine grid |
| `Tie from` | الربط من | Local mine grid and Mine grid |
| `2-3 points` | 2-3 نقاط | Local mine grid and Mine grid, a way to tie |
| `Origin and angle` | نقطة أصل وزاوية | Local mine grid, a way to tie |
| `A line each: local E, N, then CRS E, N` | سطر لكل نقطة: محلي E ثم N، ثم النظام E ثم N | Local mine grid, over the points |
| `Error of each point` | خطأ كل نقطة | Both grids, under the fit |
| `Two points fit exactly: a third shows whether the tie is right.` | نقطتان تتطابقان تمامًا: الثالثة تُظهر صحة الربط. | Both grids, with two points |
| `The scale is {pct}% off 1: a unit (feet?) or a wrong point.` | المقياس ينحرف {pct}% عن 1: وحدة (أقدام؟) أو نقطة خاطئة. | Both grids, with a doubtful scale |
| `Not tied yet` | غير مربوطة بعد | Mine grid, under its name |
| `Tied to {crs}` | مربوطة بـ {crs} | Mine grid, under its name |
| `Collar columns` | أعمدة الفوهات | Mine grid, a way to tie |
| `The collars have no such columns.` | لا توجد هذه الأعمدة في الفوهات. | Mine grid, why that way is grey |
| `A line each: mine E, N, then project E, N` | سطر لكل نقطة: المنجم E ثم N، ثم المشروع E ثم N | Mine grid, over the points |

## New project window (TASKS.csv #5887)

| English | Arabic | Where |
| --- | --- | --- |
| `Fetch terrain` | جلب التضاريس | step 1, a button |
| `OK. Fetched in the next step, once the place is known.` | حسنًا. تُجلب في الخطوة التالية بعد معرفة الموقع. | step 1, after the button |
| `No terrain? GeoStrix can fetch it.` | لا توجد تضاريس؟ يستطيع GeoStrix جلبها. | the ? card |
| `GeoStrix will fetch the terrain once your drill holes say where the project is.` | سيجلب GeoStrix التضاريس عندما تحدد ثقوب الحفر موقع المشروع. | step 2, before the drill holes are in |

## StrixViewer and 3D Modelling windows (TASKS.csv #5779, group 16)

| English | Arabic | Where |
| --- | --- | --- |
| `Keep the quotes where a name has them.` | أبقِ علامتي الاقتباس حيث يحملهما الاسم. | SQL workspace, over the tables |
| `The data as it was when this window opened.` | البيانات كما كانت عند فتح هذه النافذة. | SQL workspace, over the tables |
| `Change…` | تغيير… | Connect to database, beside the connection |
| `Stays open for the rest of this session.` | يبقى مفتوحًا حتى نهاية هذه الجلسة. | Connect to database, beside the connection |
| `Click a table to import all of it. Over {n} rows, it asks first.` | انقر جدولًا لاستيراده كاملًا. فوق {n} صف يسأل أولًا. | Connect to database, over the tables |
| `The first 20 are shown.` | تظهر أول 20. | Connect to database, under a query's rows |
| `Fine-tune… (sweep step, block model)` | الضبط الدقيق… (خطوة المسح، نموذج الكتل) | Surface query, the fold |
| `Fine-tune… (sweep step)` | الضبط الدقيق… (خطوة المسح) | Surface query, the fold without block models |
| `Fine-tune… (block model)` | الضبط الدقيق… (نموذج الكتل) | Surface query, the fold for a point |
| `Open edges` | حواف مفتوحة | Surface query and Solid tools, a figure |
| `Elevation {a} to {b} m` | الارتفاع من {a} إلى {b} م | Georeference a section, under the figures |
| `Results that changed… ({n})` | النتائج التي تغيرت… ({n}) | Compare model versions, the fold |
| `Measured from {a} of {an} vertices on A and {b} of {bn} on B: the maximum is a lower bound.` | قيس من {a} من أصل {an} رأسًا على A و{b} من أصل {bn} على B: القيمة العظمى حد أدنى. | Compare model versions, under How far the surface moved |
| `Search planes` | مستويات البحث | Compare model versions and a surface's details |
| `Only {n} band(s) between {lo} and {hi} nm: this feature cannot be mapped.` | {n} نطاق فقط بين {lo} و{hi} نانومتر: لا يمكن رسم خريطة لهذه السمة. | Hyperspectral, under the feature |

## Spectral index, Hyperspectral (TASKS.csv #5927)

| English | Arabic | Where |
| --- | --- | --- |
| `Spectral angle` | الزاوية الطيفية | the Method list |
| `Matched filter` | المرشح المطابق | the Method list |
| `RX anomaly` | شذوذ RX | the Method list |
| `Picture` | الصورة | the picture and under it |
| `Natural colour` | ألوان طبيعية | the picture and under it |
| `Short-wave infrared` | الأشعة تحت الحمراء القصيرة | the picture and under it |
| `No map units here.` | لا وحدات خريطة هنا. | the picture and under it |
| `Map outlines` | حدود الخريطة | the picture and under it |
| `Pixels` | البكسلات | the picture and under it |
| `One pixel` | بكسل واحد | the picture and under it |
| `Mean of 3 × 3` | متوسط 3 × 3 | the picture and under it |
| `Spectrum` | الطيف | the graph |
| `Click a pixel to see its spectrum.` | انقر على بكسل لرؤية طيفه. | the graph, before a click |
| `No data at this pixel.` | لا بيانات عند هذا البكسل. | the graph |
| `Use as reference` | استخدام كمرجع | under the graph |
| `USGS mineral` | معدن من USGS | under the graph |
| `Paste` | لصق | under the graph |
| `Mean of` | متوسط | under the graph |
| `Click a pixel, then Use as reference.` | انقر على بكسل، ثم «استخدام كمرجع». | under the graph |
| `Reference spectrum, or anomalies` | طيف مرجعي، أو شذوذات | What to map |
| `An absorption feature` | سمة امتصاص | What to map |
| `Change wavelengths…` | تغيير الأطوال الموجية… | the ⋯ menu |
| `Grey: water vapour, no data` | الرمادي: بخار الماء، لا بيانات | the graph |
| `Grey: no data` | الرمادي: لا بيانات | the graph |
| `The angle to a reference spectrum` | الزاوية مع طيف مرجعي | the Method list |
| `A reference against the scene's background` | مرجع مقابل خلفية المشهد | the Method list |
| `Pixels unlike the scene's background` | بكسلات تختلف عن خلفية المشهد | the Method list |
| `Wavelength and reflectance lines (µm or nm), fitted to the file's bands.` | أسطر الطول الموجي والانعكاسية (ميكرومتر أو نانومتر)، مواءمة مع نطاقات الملف. | under the graph |

## 3D View: the line under the holes (#5937)

| English | Arabic | Where |
| --- | --- | --- |
| `My holes` | ثقوبي | beside "Show all", after a hole was opened from Best intercepts |

## Planned holes and a block model's range (#5946)

| English | Arabic | Where |
| --- | --- | --- |
| `Shell at this range` | غلاف عند هذا النطاق | 3D Modelling > Block models, a model's card |
| `Collar Elev` | ارتفاع الفوهة | Planned holes, New hole (#5965) |
| `New hole` | حفرة جديدة | the page switch |
| `Typed below` | مكتوب أدناه | New hole, the Collar list |
| `Angles` | الزوايا | New hole, beside To a target |
| `Aim` | توجيه | New hole, To a target |
| `Needs the collar's E, N and Elev.` | يحتاج إلى E وN وارتفاع الفوهة. | tooltip of Aim |
| `Line or grid` | خط أو شبكة | New hole |
| `Total length` | الطول الكلي | Holes, the figures |
| `Estimated cost` | التكلفة التقديرية | Holes, the figures |
| `Checks and costs` | الفحوص والتكاليف | Holes, the fold |
| `Crossings` | التقاطعات | Holes, Export |
| `Nearest drilled` | أقرب ثقب محفور | a hole's card |
| `Nearest planned` | أقرب ثقب مخطط | a hole's card |
| `Toe` | القاع | a hole's card |
| `Lift and drift` | الرفع والانجراف | a hole's card, Target |

## Grade estimation: the hole-out check (#5988)

| English | Arabic | Where |
| --- | --- | --- |
| `Variogram fitted with the tested hole too: the error can read low.` | لوئم الفاريوغرام مع الثقب المُختبَر أيضًا: قد يبدو الخطأ أقل من حقيقته. | under the check's figures |
| `Errors by hole` | الأخطاء حسب الثقب | heading of the list |
| `Plain average` | المتوسط البسيط | a column |
| `Error share` | حصة الخطأ | a column |
| `Its part of the total squared error` | حصته من مجموع مربعات الخطأ | tooltip of Error share |

## TEM line data: poor fits and the suggested floor (#5884)

| English | Arabic | Where |
| --- | --- | --- |
| `Suggested: {v}` | المقترح: {v} | button beside Noise floor |
| `No floor suggested: too few gates.` | لا عتبة مقترحة: النوافذ قليلة جدًا. | under Noise floor |
| `No floor suggested: only {n} of {m} decays ending in noise.` | لا عتبة مقترحة: {n} فقط من {m} تخامدات تنتهي في الضوضاء. | under Noise floor |
| `Poor fit: ± {p} % from the scatter alone. The true error can be far larger.` | ملاءمة ضعيفة: ± {p}٪ من التشتت وحده. قد يكون الخطأ الحقيقي أكبر بكثير. | under a station's tau |
| `1 of {m} stations fits poorly` | محطة واحدة من {m} ملاءمتها ضعيفة | above Map the decay constant |
| `{n} of {m} stations fit poorly` | {n} من {m} محطة ملاءمتها ضعيفة | above Map the decay constant |
| `Leave them out` | استبعادها | the tick under it |
| `Poor fits left out: {n}.` | الملاءمات الضعيفة المستبعدة: {n}. | message after the map |

## A grid whose datum is not said (#5996)

| English | Arabic | Where |
| --- | --- | --- |
| `{file}: {col} says {name}.` | {file}: يذكر {col} ‏{name}. | the CRS window, over its list |

## The CRS window for any points, not only collars (#6031)

Reworded from the collars' sentences: "points" or "coordinates" for "collars".

| English | Arabic | Where |
| --- | --- | --- |
| `— your points land {km} km from here` | — تقع نقاطك على بعد {km} كم من هنا | the CRS window |
| `— the points do not fit this CRS` | — لا تتوافق النقاط مع نظام الإحداثيات هذا | the CRS window |
| `In this CRS the coordinates land off the globe: it is the wrong one.` | لا تناسب الإحداثيات هذا النظام (تقع خارج الكرة الأرضية)، لذا هو الخاطئ. | the CRS window |
| `{file}: which coordinate system are these coordinates in? No conversion is made.` | {file}: في أي نظام إحداثيات كُتبت هذه الإحداثيات؟ لا يجري أي تحويل. | the CRS window |
| `The {col} column names a local grid ({name}), not a map projection: no CRS here places it on the map.` | يسمّي العمود {col} شبكة محلية ({name})، لا إسقاطًا خرائطيًا: لا يضعها أي نظام إحداثيات هنا على الخريطة. | the CRS window |
| `{n} of {of} points have eastings {x0}–{x1} and northings {y0}–{y1}, which no UTM / MGA zone has: they look like a local mine grid.` | لدى {n} من أصل {of} نقطة شرقيات {x0}–{x1} وشماليات {y0}–{y1} لا توجد في أي منطقة UTM / MGA: تبدو شبكة منجم محلية. | the CRS window |
| `{grid} zones (from the column names), with where the points would land` | مناطق {grid} (من أسماء الأعمدة)، مع موقع النقاط في كل منها | the CRS window |
| `— at {where}` | — عند {where} | the CRS window |
| `— the points do not fit this zone` | — لا تقع النقاط ضمن هذه المنطقة | the CRS window |
| `{file}: check EPSG:{code} on the map, then use it: the column names give it. No conversion is made.` | {file}: تحقق من EPSG:{code} على الخريطة ثم استخدمه: أسماء الأعمدة تذكره. لا يجري أي تحويل. | the CRS window |
| `{file}: pick the zone where these points land: the {cols} column names say {grid}, but not which zone. No conversion is made.` | {file}: اختر النطاق الذي تقع فيه هذه النقاط: تقول أسماء الأعمدة {cols} إنها {grid} دون ذكر النطاق. لا يجري أي تحويل. | the CRS window |
| `{far} of {total} points land over 50 km from the others (up to {km} km): no single CRS places them all.` | {far} من {total} نقطة تقع على بعد يزيد على 50 كم من البقية (حتى {km} كم)، فلا نظام واحد يضعها كلها. | the CRS window |

## A replaced survey in the short message (#6041)

| English | Arabic | Where |
|---|---|---|
| `{n} hole(s) ({list})` | {n} ثقب ({list}) | in the messages after an import |
| ` Replaced {n} earlier row(s) in {v} — Ctrl+Z to undo.` | استُبدلت {n} من الصفوف السابقة في {v}؛ Ctrl+Z للتراجع. | in the messages after an import |
| `structure picks` | قياسات البنى | in the messages after an import |

## One log into several layers (#6080)

| English | Arabic | Where |
| --- | --- | --- |
| `Also {layer}: {col} (already loaded)` | {layer} أيضاً: {col} (مُحمّل مسبقاً) | The import window, beside a layer this file filled before |
| `Loaded {fileName}: {list}.` | حُمّل من {fileName}: {list}. | The message after one file filled several layers |
| `{layer} from {col} ({n} rows)` | {layer} من {col} ({n} صف) | The same message, once per layer |
| `No hole ID: {n}.` | {n} صف بلا معرّف ثقب. | The message after an import, and Help |

## One word for drillholes (#6043)

These 53 texts said بئر / آبار (well); they now say ثقب / ثقوب as the rest of the app, الفوهات for collars and سجلات ثقب الحفر for downhole logs. Two texts about LAS well files keep the word, as the English does.

| English | Arabic |
|---|---|
| `A downhole log, by its quartiles` | سجل ثقب الحفر، حسب أرباعه |
| `Nothing to export: no collars, survey or hole logs are loaded.` | لا شيء للتصدير: لم تُحمَّل فوهات أو مسوحات أو سجلات ثقوب. |
| `Exported {n} drillhole tables ({files}) as CSV in a .zip. Dips are negative = down and azimuths grid, so they import back with the defaults.` | صُدّرت {n} جداول ثقوب ({files}) بصيغة CSV داخل ملف ‎.zip. الميل سالب = للأسفل والسمت شبكي، لذا تُستورد مجددًا بالإعدادات الافتراضية. |
| `Export all drillhole tables (.zip of CSV)…` | تصدير كل جداول الثقوب (‎.zip من ملفات CSV)… |
| `The strip log could not be drawn for {n} hole(s), added without it: {holes}.` | تعذّر رسم سجل الحفر لـ {n} ثقب، أُضيفت بدونه: {holes}. |
| `Zoom to the holes` | تكبير إلى الثقوب |
| `Zoom to the holes (to include the models too: right-click the view, Zoom to fit all)` | تكبير إلى الثقوب (لتضمين النماذج أيضًا: انقر بزر الماوس الأيمن على العرض، ثم ملاءمة الكل في العرض) |
| `Added "{name}" to the map, flat at {z} m below the holes because the project has no terrain. Change its elevation under Maps; its values export as GeoTIFF from the Raster module.` | أُضيف "{name}" إلى الخريطة، مسطحًا عند {z} م أسفل الثقوب لأن المشروع بلا تضاريس. غيّر ارتفاعه من الخرائط؛ تُصدَّر قيمه بصيغة GeoTIFF من وحدة النقطية. |
| `Ore from one hole / extrapolated` | خام من ثقب واحد / مستقرأ |
| `Most of this ore is in blocks the estimate classed as extrapolated: the pit rests on grades the drilling does not surround.` | معظم هذا الخام في كتل صنّفها التقدير مستقرأة: تعتمد الحفرة على درجات لا تحيط بها الثقوب. |
| `The ground is interpolated between the collars, not a terrain.` | سطح الأرض مستكمل بين الفوهات، وليس تضاريس. |
| `Skipping from the stack (no top contacts it can use — no intervals, or every start is at a hole start or under casing, overburden, a cross-cutting or an older unit; the notes above say which): {skipped}.` | تخطي في العمود (لا توجد تماسات علوية صالحة: لا فترات، أو كل بداية عند بداية الثقب أو تحت تغليف أو غطاء أو وحدة قاطعة أو وحدة أقدم؛ الملاحظات أعلاه تبيّن أيها): {skipped}. |
| `* Azimuth and dip of the shallowest survey station: the collar record has none.` | * السمت والميل من أقرب محطة مسح إلى السطح: سجل الفوهة لا يحتويهما. |
| `, at {md} m down this hole` | ، على عمق {md} م في هذا الثقب |
| `It lies {km} km from the drillholes: check its coordinate system (a neighbouring UTM zone?).` | يقع على بعد {km} كم من الثقوب: تحقق من نظام إحداثياته (منطقة UTM مجاورة؟). |
| `"{label}": no solid and no volume were made — the intercepts do not behave like one vein (midpoints {v} m RMS off one plane for a {v2} m mean thickness, {v3} intercepts per hole). Split the code into single veins (Modelling codes, intercept sets) and model each.` | "{label}": لم يُنشأ مجسم ولا حجم — التقاطعات لا تتصرف كعرق واحد (نقاط المنتصف على بعد {v} م RMS عن مستوى واحد لسماكة متوسطة {v2} م، و{v3} تقاطعات لكل ثقب). قسّم الرمز إلى عروق منفردة (رموز النمذجة، مجموعات التقاطعات) ونمذج كلًا منها. |
| `{n} intervals reference hole "{hole_id}", which has no matching collar.{v}` | {n} فترات تشير إلى الثقب "{hole_id}"، الذي لا فوهة له.{v} |
| `{n} points reference hole "{hole_id}", which has no matching collar.{v}` | {n} نقاط تشير إلى الثقب "{hole_id}"، الذي لا فوهة له.{v} |
| `{n} assay intervals reference hole "{hole_id}", which has no matching collar.{v}` | {n} فترات تحليل تشير إلى الثقب "{hole_id}"، الذي لا فوهة له.{v} |
| `Filter holes by a collar field` | تصفية الثقوب حسب حقل في ملف الفوهات |
| `Downhole logs and custom fields (at each sample's depth)` | سجلات الثقب والحقول المخصّصة (عند عمق كل عينة) |
| `Any two axes: assay elements, or a downhole log / custom-layer field read at each sample's mid-depth in the same hole.` | أي محورين: عناصر التحليل، أو سجل ثقب الحفر / حقل طبقة مخصّصة يُقرأ عند منتصف عمق كل عينة في الثقب نفسه. |
| `Downhole log channels` | قنوات سجل ثقب الحفر |
| `{fileName}: {n} downhole log channel(s) imported as numeric layers{v}: {list}. The first is shown; the others are in the Layers list.` | {fileName}: استُوردت {n} قناة من سجل ثقب الحفر كطبقات رقمية{v}: {list}. تُعرض الأولى؛ والبقية في قائمة الطبقات. |
| `On the ground between the collars` | على سطح الأرض بين الفوهات |
| `On the ground between the collars (no terrain): the holes are drawn over it` | على سطح الأرض بين الفوهات (بلا تضاريس): تُرسم الثقوب فوقها |
| `Unsampled metres inside a sampled hole` | الأمتار غير المأخوذ منها عينات داخل ثقب أُخذت منه عينات |
| `from a downhole log I pick` | من سجل ثقب الحفر أختاره |
| `Downhole log that fills the unsampled metres` | سجل ثقب الحفر الذي يملأ الأمتار غير المعاينة |
| `{s} of the {d} m drilled in the {n} hole(s) that carry {symbol} are sampled ({p} %).` | {s} من أصل {d} م محفورة في {n} ثقب يحمل {symbol} مأخوذ منها عينات ({p} %). |
| `Unsampled metres read as barren: {m} m in {n} hole(s) filled at the value typed ({v}).` | قُرئت الأمتار غير المأخوذ منها عينات كعقيمة: مُلئت {m} م في {n} ثقب بالقيمة المكتوبة ({v}). |
| `Unsampled metres read as not known: {m} m of the holes that carry {symbol} have no sample, and the estimate can carry grade into them.` | قُرئت الأمتار غير المأخوذ منها عينات كغير معروفة: {m} م من الثقوب التي تحمل {symbol} بلا عينة، ويمكن أن يحمل التقدير المحتوى إليها. |
| `Choose how the unsampled metres inside the sampled holes are read (and, for barren, type their value) before running.` | اختر كيف تُقرأ الأمتار غير المأخوذ منها عينات داخل الثقوب المأخوذ منها عينات (وإن كانت عقيمة فاكتب قيمتها) قبل التشغيل. |
| `Any two axes: assay elements, or a downhole log / custom-layer field averaged over each sample's interval in the same hole (length-weighted).` | أي محورين: عناصر التحليل، أو سجل ثقب الحفر / حقل طبقة مخصصة بمتوسط على فاصل كل عينة في الثقب نفسه (موزون بالطول). |
| `{n} of the file's {total} interval(s) overlap another in the same hole ({holes} hole(s)); {pct}% have {col} = {value}, which may mark out-of-date rows: the row filter can leave them out.` | {n} من فواصل الملف البالغة {total} تتداخل مع فاصل آخر في الثقب نفسه، في {holes} ثقب؛ لدى {pct}% منها {col} = {value}، وقد يدل ذلك على الصفوف القديمة: يمكن لمرشح الصفوف في الحوار استبعادها. |
| `{n} of the file's {total} interval(s) overlap another of the same hole, in {holes} hole(s); no column of the file marks them.` | {n} من فواصل الملف البالغة {total} تتداخل مع فاصل آخر في الثقب نفسه، في {holes} ثقب؛ ولا يوجد عمود في الملف يميزها. |
| `{fileName}: {n} of {total} interval(s) overlap another of the same hole, in {holes} hole(s); {pct}% of them have {col} = {value}, which may mark the out-of-date rows: the import's row filter can leave them out.` | {fileName}: {n} من {total} فاصل تتداخل مع فاصل آخر في الثقب نفسه، في {holes} ثقب؛ لدى {pct}% منها {col} = {value}، وقد يدل ذلك على الصفوف القديمة: يمكن لمرشح صفوف الاستيراد استبعادها. |
| `From drillholes alone: 3D Modelling > Stratigraphic stack or Implicit surface; or tick 'Use the drillholes' logged contacts' above with each code's unit.` | من الثقوب وحدها: النمذجة ثلاثية الأبعاد > العمود الطبقي أو السطح الضمني؛ أو حدد أعلاه «استخدم التماسات المسجلة للثقوب» مع وحدة كل رمز. |
| `WA bedded iron (WAMEX report A119232): 147 shallow holes from 2018 on one block of a flat-lying iron deposit under cover, with strand logs, XRF assays, downhole density, gamma and magnetic-susceptibility logs, and Geoscience Australia's magnetic grid over it — nothing synthesized.` | حديد طبقي من أستراليا الغربية (تقرير WAMEX رقم A119232): 147 ثقباً ضحلاً من عام 2018 في قطاع واحد من راسب حديد شبه أفقي تحت غطاء، مع سجلات الطبقات وتحاليل XRF وتسجيلات الكثافة وغاما والقابلية المغناطيسية في الثقوب، وشبكة Geoscience Australia المغناطيسية فوقه؛ لا شيء مُصطنع. |
| `{name} downhole logs: {list} — along the holes in StrixViewer, in Geophysics > Downhole logs and among the modelling tools' numeric sources.` | سجلات ثقب الحفر من {name}: {list}؛ على طول الثقوب في StrixViewer، وفي الجيوفيزياء > سجلات ثقب الحفر، وضمن المصادر الرقمية لأدوات النمذجة. |
| `The {name} downhole logs didn't load.` | تعذّر تحميل سجلات ثقب الحفر من {name}. |
| `Any three corners: assay elements in their own units, or a downhole log / custom-layer field averaged over each sample's interval, each times its factor; each sample is placed by its three values' shares of their sum.` | أي ثلاثة رؤوس: عناصر تحليل بوحداتها، أو سجل ثقب الحفر / حقل طبقة مخصصة بمتوسطه على فترة كل عينة، كل منها مضروب في معامله؛ تُوضع كل عينة بحسب حصة قيمها الثلاث من مجموعها. |
| `Metal in blocks wholly above or below their samples` | المعدن في الكتل الواقعة كليًا فوق عيّناتها أو تحتها |
| `Metal (about) from the log filling the unsampled metres` | المعدن (تقريبًا) من السجل الذي ملأ الأمتار غير المعاينة |
| `Mostly one hole` | ثقب واحد في الغالب |
| `Volume with at least {p} % of the weight from one hole` | الحجم الذي يأتي {p} % على الأقل من وزنه من ثقب واحد |
| `One hole only: {p} %` | ثقب واحد فقط: {p} % |
| `{p} % of the metal at the {c} cut-off is in blocks the estimate carried up or down the holes past every sample informing them. Unsampled chips count as not known unless the estimate filled them.` | {p} % من المعدن عند حد القطع {c} في كتل حملها التقدير صعودًا أو نزولًا في الثقوب متجاوزًا كل عينة تغذيها. يُعد فتات الحفر غير المأخوذ منه عينات غير معروف ما لم يملأه التقدير. |
| `{p} % of the metal at the {c} cut-off is in blocks the estimate carried up or down the holes past every sample informing them. Unsampled core counts as not known unless the estimate filled it.` | {p} % من المعدن عند حد القطع {c} في كتل حملها التقدير صعودًا أو نزولًا في الثقوب متجاوزًا كل عينة تغذيها. يُعد اللباب غير المأخوذ منه عينات غير معروف ما لم يملأه التقدير. |
| `Added "{name}" to the map on the ground interpolated between the collars (the project has no terrain).` | أُضيفت "{name}" إلى الخريطة على سطح الأرض المستكمَل بين الفوهات (المشروع بلا تضاريس). |
| `A wrong UTM zone puts the collars hundreds of kilometres from the project.` | منطقة UTM خاطئة تضع الفوهات على بعد مئات الكيلومترات من المشروع. |
| `{n} holes, one colour each: too many for a key (the exported figure lists them)` | {n} ثقباً، لون لكل منها: أكثر من أن تُعرض في مفتاح (يسردها الشكل المُصدَّر) |
| `Zoom to the holes (everything: right-click, Zoom to fit all)` | تكبير إلى الثقوب (الكل: انقر بالزر الأيمن، ثم ملاءمة الكل في العرض) |
| `Downhole dip guide: the structure log has no contact or bedding code, so no guide is applied.` | دليل الميل داخل الثقب: لا يحتوي سجل البنى على رمز تماس أو تطبق، لذا لم يُطبَّق أي دليل. |
| `Most of this volume is in extrapolated or unsupported blocks: the tonnage rests on grades the drilling does not surround.` | معظم هذا الحجم في كتل مستقرأة أو بلا دعم: الحمولة تعتمد على درجات لا تحيط بها الثقوب. |
| `"{label}" was closed ARTIFICIALLY at the edge of the grid ({closingVertices} of its vertices sit there, not on a grade boundary). With no search radius its volume depends on how far the grid reaches past the drilling. Read it as where grades might extend, not a measured volume.` | أُغلق «{label}» إغلاقًا اصطناعيًا عند حافة الشبكة ({closingVertices} من رؤوسه هناك، لا على حد للمحتوى). من دون نصف قطر بحث يعتمد حجمه على مدى امتداد الشبكة خارج الثقوب. اقرأه امتدادًا محتملًا للمحتويات، لا حجمًا مَقيسًا. |
| `{unitName}: {n} hole(s) give more than one top of this one surface ({list}), so it is forced through all of them. A repeated unit is several surfaces: split it with Modelling codes (Number or Connect) or an intercept set.` | {unitName}: يعطي {n} ثقب أكثر من سطح علوي لهذا السطح الواحد ({list})، فيُجبر على المرور بها كلها. الوحدة المتكررة عدة أسطح: قسّمها برموز النمذجة (الترقيم أو ربط) أو بمجموعة تقاطعات. |
| `In {crs}, {file} lies {km} km from your data.` | في {crs}، يقع {file} على بعد {km} كم من بياناتك. |
