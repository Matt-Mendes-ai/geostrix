// two made-up TEM line files: a CSV with no gate times, and one in the Aarhus Workbench layout that states its CRS and its times
export const CSV = ["x,y,line,ch1,ch2,ch3,ch4", ...Array.from({ length: 6 }, (_, i) => `${352000 + i * 25},6335000,1,100,50,20,8`)].join("\n");
export function mapUtm(epsg = 32609) {
  const t = [0.01, 0.03, 0.1, 0.3, 1, 3], cols = ["LINE_NO", "UTMX", "UTMY", "TOPO", ...t.map((_, k) => `DBDT_CH1GT${k + 1}`)];
  const rows = Array.from({ length: 8 }, (_, i) => [100, 352000 + i * 25, 6335000, 600, ...t.map((x) => (1e3 * Math.exp(-x / 0.6)).toExponential(5))].join(" "));
  return ["/INFO", "/ made-up stations, Aarhus Workbench layout", "/DUMMY", "/9999", "/COORDINATE SYSTEM", `/ UTM zone 9N, epsg:${epsg}`, "/GATE TIMES CHANNEL 1", "/ " + t.map((x) => (x / 1000).toExponential(4)).join(" "), "/ " + cols.join(" "), ...rows].join("\n");
}
