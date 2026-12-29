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
| `The coordinates don't fit this CRS (they land off the globe), so it is the wrong one.` | لا تناسب الإحداثيات هذا النظام (تقع خارج الكرة الأرضية)، لذا هو الخاطئ. | the CRS window |
| `{file}: which coordinate system are these coordinates in? No conversion is made.` | {file}: في أي نظام إحداثيات كُتبت هذه الإحداثيات؟ لا يجري أي تحويل. | the CRS window |
| `The {col} column names a local grid ({name}), not a map projection: no CRS here places it on the map.` | يسمّي العمود {col} شبكة محلية ({name})، لا إسقاطًا خرائطيًا: لا يضعها أي نظام إحداثيات هنا على الخريطة. | the CRS window |
| `{n} of {of} points have eastings {x0}–{x1} and northings {y0}–{y1}, which no UTM / MGA zone has: they look like a local mine grid.` | لدى {n} من أصل {of} نقطة شرقيات {x0}–{x1} وشماليات {y0}–{y1} لا توجد في أي منطقة UTM / MGA: تبدو شبكة منجم محلية. | the CRS window |
| `{grid} zones (from the column names), with where the points would land` | مناطق {grid} (من أسماء الأعمدة)، مع موقع النقاط في كل منها | the CRS window |
| `— at {where}` | — عند {where} | the CRS window |
| `— the points do not fit this zone` | — لا تقع النقاط ضمن هذه المنطقة | the CRS window |
| `{file}: check EPSG:{code} on the map, then use it: the column names give it. No conversion is made.` | {file}: تحقق من EPSG:{code} على الخريطة ثم استخدمه: أسماء الأعمدة تذكره. لا يجري أي تحويل. | the CRS window |
| `{file}: pick the zone where these points land: the {cols} column names say {grid}, but not which zone. No conversion is made.` | {file}: اختر النطاق الذي تقع فيه هذه النقاط: تقول أسماء الأعمدة {cols} إنها {grid} دون ذكر النطاق. لا يجري أي تحويل. | the CRS window |
| `{far} of the {total} points land over 50 km from the others (up to {km} km), so no single CRS places them all.` | {far} من {total} نقطة تقع على بعد يزيد على 50 كم من البقية (حتى {km} كم)، فلا نظام واحد يضعها كلها. | the CRS window |

## A replaced survey in the short message (#6041)

| English | Arabic | Where |
|---|---|---|
| `{n} hole(s) ({list})` | {n} ثقب ({list}) | in the messages after an import |
