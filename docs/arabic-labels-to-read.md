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
