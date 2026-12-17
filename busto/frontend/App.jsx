import React from "react";
import { api } from "./user/api.js";
import { requestJson } from "./shared/request.js";
// Turns an inline CSS string ("a-b:1;c:2") into a React style object.
function css(str) {
  const o = {};
  String(str || "").split(";").forEach((d) => {
    const i = d.indexOf(":");
    if (i < 0) return;
    let k = d.slice(0, i).trim();
    const val = d.slice(i + 1).trim();
    if (!k) return;
    if (!k.startsWith("--")) {
      if (k.startsWith("-")) k = k.slice(1);
      k = k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (/^(webkit|moz|ms)[A-Z]/.test(k)) k = k[0].toUpperCase() + k.slice(1);
    }
    o[k] = val;
  });
  return o;
}
const Hd = ({ back, title }) => (<div className="hd"><button className="bk" aria-label="Back" onClick={back}>‹</button><div className="ht">{title}</div></div>);
const Sw = ({ on, label, s, fn, k }) => (<button className="sw" role="switch" aria-checked={on} aria-label={label} style={css(s)} onClick={fn}><span className="kn" style={css(k)}></span></button>);
const Logo = () => (<><img src="/icon.png" alt="BUSTO" style={{width: "44px", height: "44px", objectFit: "contain", display: "block", marginLeft: "8px"}} /><div className="ht" style={{letterSpacing: "3px"}}>BUSTO</div></>);
const Screen = ({ show, back, title, children }) => show ? (<div className="sc"><Hd back={back} title={title} /><div className="bd">{children}</div></div>) : null;
const GROW = {flexGrow: "1"}, YEL = {background: "#FFC52F", color: "#30332B"}, INK = {color: "#30332B"}, H24 = {fontSize: "24px", fontWeight: "800"};
const XY = [[40,250],[90,190],[150,200],[210,130],[270,110],[320,40]];
const mapPoints = (n) => { const m = Math.max(2, n); return Array.from({ length: m }, (_, i) => { const f = i / (m - 1) * (XY.length - 1), k = Math.min(Math.floor(f), XY.length - 2), r = f - k; return [XY[k][0] + (XY[k + 1][0] - XY[k][0]) * r, XY[k][1] + (XY[k + 1][1] - XY[k][1]) * r]; }); };
const THEME_VARS = {
  light: { "--bg": "#FFF9ED", "--surface": "#FFFFFF", "--text": "#30332B", "--text2": "#6F6F67", "--border": "#E0D9C6", "--line-strong": "#30332B", "--inv": "#30332B", "--inv-text": "#FFF9ED", "--inv-line": "#30332B", "--sand": "#E7DFC9", "--map": "#EDE6D3", "--map-veil": "rgba(237,230,211,.92)", "--road": "#FFF9ED", "--route": "#30332B", "--mapstroke": "#30332B", "--sw-on": "#30332B", "--sw-off": "#B9B4A3", "--knob-on": "#FFC52F", "--chip-on": "#30332B", "--chip-on-text": "#FFF9ED", "--live-bg": "#30332B", "--unavail": "#D9D5C8", "--scrim": "rgba(48,51,43,.72)", "--dock": "#30332B", "--dock-line": "#30332B", "--dock-shadow": "0 8px 24px rgba(48,51,43,.28),0 1px 3px rgba(48,51,43,.2)" },
  dark: { "--bg": "#20231F", "--surface": "#30332B", "--text": "#FFF9ED", "--text2": "#C7C7BC", "--border": "#484B43", "--line-strong": "#8E9185", "--inv": "#30332B", "--inv-text": "#FFF9ED", "--inv-line": "#484B43", "--sand": "#3A3D34", "--map": "#2A2D26", "--map-veil": "rgba(42,45,38,.92)", "--road": "#3A3E35", "--route": "#C7C7BC", "--mapstroke": "#20231F", "--sw-on": "#FFC52F", "--sw-off": "#5A5E54", "--knob-on": "#30332B", "--chip-on": "#FFC52F", "--chip-on-text": "#30332B", "--live-bg": "#484B43", "--unavail": "#484B43", "--scrim": "rgba(0,0,0,.62)", "--dock": "#30332B", "--dock-line": "#484B43", "--dock-shadow": "0 10px 28px rgba(0,0,0,.5),0 1px 3px rgba(0,0,0,.4)" }
};
const THEME_OPTS = [["light", "Light Mode", "Cream background with white cards"], ["dark", "Dark Mode", "Easy on the eyes at night"], ["system", "Use Device Settings", "Follow your phone's appearance setting"]];
const BADGE = { Live: "background:var(--live-bg);color:#FFC52F", Estimated: "background:#FFC52F;color:#30332B;border:2px dashed #30332B", Unavailable: "background:var(--unavail);color:var(--text);text-decoration:line-through" };
const FAQS = [
  ["How do I find my bus?", "Search using the bus name, 6-digit code, route or any stop name. Select a result to see its route, stops and status."],
  ["What do Live, Estimated and Unavailable mean?", "Live: recent location from passengers. Estimated: a rough position from fewer or older updates. Unavailable: nobody is sharing right now."],
  ["Do I have to share my location?", "No. Inside the Bus is optional and you can stop at any time."],
  ["Is this real data?", "Bus details are managed by the BUSTO admin. Live location appears when a passenger travelling in that bus voluntarily shares GPS."]
];
const NOTIFS = [
  ["Find buses by name or route", "Search using a bus name, code, route or stop name."],
  ["Location sharing is off", "Turn on Inside the Bus only if you want to help."],
  ["Welcome to BUSTO", "Track Kerala buses with a 6-digit code."]
];
class Busto extends React.Component {
  constructor(props) {
    super(props);
    let th = "system", sd = false;
    try { const v = window.localStorage.getItem("busto-theme"); if (v === "light" || v === "dark" || v === "system") th = v; } catch (e) {}
    try { sd = !!window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) {}
    this.state = { showPw: false, buses: {}, loadErr: "", theme: th, sysDark: sd, screen: "splash", hist: [], step: 0, code: "", bus: null, recent: [], favs: {}, ps: {}, sel: null, pm: false, inside: false, perm: false, modal: null, sstate: "idle", searchResults: null, nb: "idle", nearbyCodes: [], user: null, authTab: "login", authRole: "user", authStep: "form", otp: "", resetPw: "", resetCpw: "", em: "", pw: "", cpw: "", nm: "", adminCode: "", authErr: "", authLoad: false, nread: {}, ncleared: false, set: { alerts: true, anon: true, saver: false }, rtype: null, rtext: "", rstate: "form", rErr: "", supportMessage: "", faq: -1, toast: "" };
    try { const savedUser = JSON.parse(window.localStorage.getItem("busto-user") || "null"); if (savedUser?.name) { this.state.user = savedUser.name; this.state.screen = "home"; this._started = true; } if (savedUser?.email) this.state.em = savedUser.email; } catch (e) {}
  }
  componentDidMount() {
    this.loadBuses();
    api("/api/state").then((saved) => this.setState({ favs: saved.favorites || {}, recent: saved.recent || [], set: saved.settings || this.state.set, nread: saved.nread || {}, ncleared: !!saved.ncleared })).catch(() => {});
    try {
      this._mql = window.matchMedia("(prefers-color-scheme: dark)");
      this._mqh = (e) => this.setState({ sysDark: !!e.matches });
      if (this._mql.addEventListener) this._mql.addEventListener("change", this._mqh); else if (this._mql.addListener) this._mql.addListener(this._mqh);
      this.setState({ sysDark: !!this._mql.matches });
    } catch (e) {}
    this._t = setTimeout(() => { if (this.state.screen === "splash" && !this._started) this.setState({ screen: "onboard" }); }, 3000);
    this._i = setInterval(() => {
      const st = this.state;
      if (["track", "route", "nearby", "contribute", "home"].indexOf(st.screen) < 0) return;
      const ps = Object.assign({}, st.ps);
      Object.keys(st.buses).forEach((c) => { const b = st.buses[c]; if (b.sp) ps[c] = (ps[c] + b.sp) % 1; });
      this.setState({ ps, sim: ((st.sim || 0) + 0.01) % 1 }); // FIX-5: bus demo progress, +1% per second, back to start after the end
    }, 1000);
    this._locationPoll = setInterval(() => {
      const code = this.state.bus;
      if (code && ["track", "route", "contribute"].includes(this.state.screen)) api("/api/buses/" + code).then((bus) => this.setState({ buses: Object.assign({}, this.state.buses, { [code]: bus }), ps: Object.assign({}, this.state.ps, { [code]: this.fwd(this.state.ps[code], bus.p0) }) })).catch(() => {}); // FIX-4: forward-only progress
    }, 7000);
  }
  componentWillUnmount() { try { if (this._mql && this._mql.removeEventListener) this._mql.removeEventListener("change", this._mqh); } catch (e) {} if (this._gpsWatch != null && navigator.geolocation) navigator.geolocation.clearWatch(this._gpsWatch); clearTimeout(this._t); clearInterval(this._i); clearInterval(this._locationPoll); clearTimeout(this._toast); }
  // FIX-4: ignore small backward jumps in progress (GPS jitter) so the bus keeps moving forward
  fwd(oldP, newP) { return Number.isFinite(oldP) && newP < oldP && oldP - newP < 0.5 ? oldP : newP; }
  persistState(patch) {
    const payload = { favorites: patch.favs || this.state.favs, recent: patch.recent || this.state.recent, settings: patch.set || this.state.set, nread: patch.nread || this.state.nread, ncleared: patch.ncleared ?? this.state.ncleared };
    this.setState(patch);
    api("/api/state", { method: "PUT", body: payload }).catch(() => {});
  }
  sendLocation(bus, position) {
    if (!bus || !position?.coords) return;
    api("/api/locations", { body: { bus, latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy } }).catch(() => {});
  }
  startSharing(bus) {
    if (!navigator.geolocation) { this.toast("Location is not available on this device"); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      this.setState({ perm: true, inside: true, pm: true });
      this.sendLocation(bus, position);
      if (this._gpsWatch != null) navigator.geolocation.clearWatch(this._gpsWatch);
      this._gpsWatch = navigator.geolocation.watchPosition((next) => this.sendLocation(bus, next), () => {}, { enableHighAccuracy: true, maximumAge: 10000 });
      this.toast("Sharing started");
    }, () => this.toast("Could not access your location. Check device permission."), { enableHighAccuracy: true, timeout: 10000 });
  }
  stopSharing(bus = this.state.bus) {
    if (this._gpsWatch != null && navigator.geolocation) navigator.geolocation.clearWatch(this._gpsWatch);
    this._gpsWatch = null;
    if (bus) api("/api/locations", { method: "DELETE", body: { bus } }).catch(() => {});
    this.setState({ inside: false });
  }
  refreshNearbyFromServer(coords) {
    const load = (p) => {
      this._nearbyCoords = p;
      this.setState({ nb: "loading" });
      Promise.all([api(`/api/buses/nearby?lat=${p.latitude}&lon=${p.longitude}`), api("/api/buses")]).then(([r, all]) => {
        const nearbyCodes = r.buses.map((b) => b.code);
        const buses = Object.assign({}, this.state.buses, all.buses, ...r.buses.map((b) => ({ [b.code]: b })));
        this.setState({ buses, nearbyCodes, nb: "ready" });
      }).catch(() => this.setState({ nb: "idle" }));
    };
    if (coords) return load(coords);
    if (this._nearbyCoords) return load(this._nearbyCoords);
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => load(p.coords), () => this.setState({ nb: "idle" }), { enableHighAccuracy: true, timeout: 10000 });
    else this.setState({ nb: "idle" });
  }
  async loadBuses() {
    this.setState({ loadErr: "" });
    try {
      const r = await api("/api/buses");
      const ps = {};
      Object.keys(r.buses).forEach((c) => { ps[c] = r.buses[c].p0; });
      this.setState({ buses: r.buses, ps });
    } catch (e) { this.setState({ loadErr: "Cannot reach the server." }); }
  }
  toast(m) { clearTimeout(this._toast); this.setState({ toast: m }); this._toast = setTimeout(() => this.setState({ toast: "" }), 2400); }
  go(s, extra) { const st = this.state; this.setState(Object.assign({ screen: s, hist: st.hist.concat([st.screen]) }, extra || {})); }
  tab(s) { this.setState({ screen: s, hist: [] }); }
  back() { const h = this.state.hist.slice(); const s = h.pop() || "home"; this.setState({ screen: s, hist: h, modal: null }); }
  open(code) {
    const st = this.state;
    if (st.inside && st.bus !== code) this.stopSharing(st.bus);
    const rec = [code].concat(st.recent.filter((c) => c !== code)).slice(0, 3);
    this.persistState({ recent: rec });
    this.go("track", { bus: code, sel: null, inside: false, recent: rec, sstate: "idle", code: "" });
  }
  eta(b, p, i) {
    if (b.location) {
      if (!b.onRoute) return { t: "—", note: "GPS location is outside the saved route." };
      if (i < b.nextStopIndex) return { t: "Departed", note: "The bus has passed this stop." };
      const minutes = b.etas?.[i];
      return { t: (b.status === "Estimated" ? "~" : "") + minutes + " min", note: "Approximate ETA from GPS position and saved route." };
    }
    if (b.status === "Unavailable") return { t: "—", note: "No live location, so no arrival estimate." };
    const t = i / Math.max(1, b.stops.length - 1);
    if (p > t + 0.001) return { t: "Departed", note: "The bus has passed this stop." };
    const m = Math.max(1, Math.round((t - p) * b.dur));
    return b.status === "Live" ? { t: m + " min", note: "Live estimate from recent passenger GPS updates." } : { t: "~" + m + " min", note: "Approximate estimate; the latest GPS update may be delayed." };
  }
  mk(c) {
    const st = this.state; const b = st.buses[c]; const fav = !!st.favs[c];
    return { code: c, name: b.name, route: b.route, stops: b.stops || [], status: b.status, dist: b.dist, badgeStyle: BADGE[b.status], fav, open: () => this.open(c),
      toggleFav: () => { const f = Object.assign({}, this.state.favs); f[c] = !f[c]; this.persistState({ favs: f }); this.toast(f[c] ? "Added to favourites" : "Removed from favourites"); } };
  }
  toggleSw(k) { const s = Object.assign({}, this.state.set); s[k] = !s[k]; this.persistState({ set: s }); }
  sw(on) { return { style: "background:" + (on ? "var(--sw-on)" : "var(--sw-off)"), knob: "left:" + (on ? 24 : 4) + "px;" + (on ? "background:var(--knob-on)" : "") }; }
  renderVals() {
    const st = this.state; const sc = st.screen; const BUSES = st.buses;
    const recentCodes = st.recent.filter((c) => BUSES[c]);
    const eff = st.theme === "system" ? (st.sysDark ? "dark" : "light") : st.theme;
    const tv = THEME_VARS[eff];
    const themeVars = Object.keys(tv).map((k) => k + ":" + tv[k]).join(";") + ";color-scheme:" + eff + ";";
    const themeName = (THEME_OPTS.filter((o) => o[0] === st.theme)[0] || THEME_OPTS[2])[1];
    const slides = [
      { title: "Meet BUSTO", body: "Passenger-powered live bus tracking for Kerala, for private and KSRTC buses." },
      { title: "Search by bus name or code", body: "Find a registered bus using its name, 6-digit code, route or stop." },
      { title: "Share only if you choose", body: "Passengers inside a bus can optionally share GPS to help others. You can stop at any time." },
      { title: "Find buses nearby", body: "Allow location to see buses sharing GPS near you. Save favourites and return to recent searches anytime." }
    ];
    const sl = slides[st.step];
    const bc = BUSES[st.bus] ? st.bus : Object.keys(BUSES)[0]; const b = BUSES[bc]; const PT = mapPoints(b.stops.length), LAST = PT.length - 1;
    const gpsLatitude = Number(b.location?.latitude); const gpsLongitude = Number(b.location?.longitude);
    const gpsCoordinates = Number.isFinite(gpsLatitude) && Number.isFinite(gpsLongitude) ? `${gpsLatitude.toFixed(4)}, ${gpsLongitude.toFixed(4)}` : "GPS coordinates unavailable";
    const rawProgress = Number(st.ps[bc] ?? b.p0);
    const p = Number.isFinite(rawProgress) ? Math.max(0, Math.min(rawProgress, 0.9999)) : 0;
    const live = b.status !== "Unavailable";
    const ap = b.location ? Math.min(st.sim || 0, 0.9999) : p; // FIX-5: marker position (slow loop along the route)
    const tr = ap < 0.02 ? "none" : "left 1s linear,top 1s linear"; // FIX-5: no sliding back at the restart
    const f = Math.min(ap, 0.9999) * LAST; const i0 = Math.floor(f); const fr = f - i0;
    const bx = PT[i0][0] + (PT[i0 + 1][0] - PT[i0][0]) * fr; const by = PT[i0][1] + (PT[i0 + 1][1] - PT[i0][1]) * fr;
    const next = b.location ? b.nextStopIndex : Math.min(LAST, Math.ceil(p * LAST - 0.001));
    const stopsAll = b.stops.map((n, i) => { const e = this.eta(b, p, i); const gone = b.location ? i < next : (live && p > i / LAST + 0.001); const sel = st.sel === i;
      return { i, name: n, eta: e.t, note: e.note, state: gone ? "Passed" : (live && i === next ? "Next stop" : "Upcoming"), style: sel ? "background:#FFC52F;color:#30332B" : "", dot: "width:14px;height:14px;border-radius:7px;flex-shrink:0;border:3px solid var(--text);background:" + (gone ? "var(--text)" : "var(--surface)"), pick: () => this.setState({ sel: i }) }; });
    const sel = st.sel != null ? stopsAll[st.sel] : { name: "", eta: "", note: "" };
    const unread = st.ncleared ? 0 : NOTIFS.filter((n, i) => !st.nread[i]).length;
    const caughtUp = unread === 0;
    const fav = !!st.favs[bc];
    const pmSw = this.sw(st.pm); const inSw = this.sw(st.inside);
    const shareCls = st.inside ? "" : "dk";
    const isReg = st.authTab === "reg";
    const codes = Object.keys(BUSES);
    const chip = (on) => "background:" + (on ? "var(--chip-on)" : "transparent") + ";color:" + (on ? "var(--chip-on-text)" : "var(--text)");
    const tabsDef = [["home", "Home", "M4 11l8-7 8 7v9H4z"], ["code", "Code", "M5 8h14M5 16h14M9 4l-2 16M17 4l-2 16"], ["nearby", "Nearby", "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"], ["saved", "Saved", "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"], ["profile", "Profile", "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6"]];
    const nearbyUser = this._nearbyCoords && Number.isFinite(Number(this._nearbyCoords.latitude)) && Number.isFinite(Number(this._nearbyCoords.longitude)) ? { latitude: Number(this._nearbyCoords.latitude), longitude: Number(this._nearbyCoords.longitude) } : null;
    const nearbyBuses = st.nearbyCodes.map((code) => ({ code, bus: BUSES[code] })).filter((x) => x.bus?.location && Number.isFinite(Number(x.bus.location.latitude)) && Number.isFinite(Number(x.bus.location.longitude))).map((x) => ({ code: x.code, latitude: Number(x.bus.location.latitude), longitude: Number(x.bus.location.longitude) }));
    const nearbyPoints = [nearbyUser, ...nearbyBuses].filter(Boolean);
    const latMin = nearbyPoints.length ? Math.min(...nearbyPoints.map((p) => p.latitude)) : 0, latMax = nearbyPoints.length ? Math.max(...nearbyPoints.map((p) => p.latitude)) : 1;
    const lonMin = nearbyPoints.length ? Math.min(...nearbyPoints.map((p) => p.longitude)) : 0, lonMax = nearbyPoints.length ? Math.max(...nearbyPoints.map((p) => p.longitude)) : 1;
    const latSpan = Math.max(latMax - latMin, 0.01), lonSpan = Math.max(lonMax - lonMin, 0.01);
    const nearbyXY = (p) => ({ x: 28 + ((p.longitude - lonMin + lonSpan * 0.15) / (lonSpan * 1.3)) * 302, y: 264 - ((p.latitude - latMin + latSpan * 0.15) / (latSpan * 1.3)) * 228 });
    const nearbyFallback = codes.map((code) => {
      const bus = BUSES[code]; const loc = bus.location;
      const dist = nearbyUser && loc ? 6371 * 2 * Math.asin(Math.sqrt(Math.sin((Number(loc.latitude) - nearbyUser.latitude) * Math.PI / 360) ** 2 + Math.cos(nearbyUser.latitude * Math.PI / 180) * Math.cos(Number(loc.latitude) * Math.PI / 180) * Math.sin((Number(loc.longitude) - nearbyUser.longitude) * Math.PI / 360) ** 2)) : null;
      return { code, route: bus.route.replace(" - ", " → "), dist: Number.isFinite(dist) ? `${dist.toFixed(1)} km` : null, name: bus.name, status: bus.status, badgeStyle: BADGE[bus.status], open: () => this.open(code) };
    });
    const nbFallback = st.perm && st.nb !== "loading" && st.nearbyCodes.length === 0;
    const nbList = st.perm && st.nb !== "loading" && st.nearbyCodes.length > 0;
    return {
      themeVars,
      fAppearance: sc === "appearance", toAppearance: () => this.go("appearance"),
      themeLabel: st.theme === "system" ? "Use Device Settings (" + (eff === "dark" ? "dark" : "light") + " now)" : themeName,
      themeNote: "Showing " + (eff === "dark" ? "Dark" : "Light") + " Mode" + (st.theme === "system" ? ", following your device." : "."),
      themeOpts: THEME_OPTS.map((o) => { const on = st.theme === o[0]; return { label: o[1], desc: o[2], on, style: on ? "border:2px solid #FFC52F" : "", dot: "width:22px;height:22px;border-radius:11px;border:2px solid " + (on ? "#FFC52F" : "var(--line-strong)") + ";flex-shrink:0;box-sizing:border-box;" + (on ? "background:#FFC52F;box-shadow:inset 0 0 0 4px var(--surface)" : ""), pick: () => { this.setState({ theme: o[0] }); try { window.localStorage.setItem("busto-theme", o[0]); } catch (e) {} this.toast(o[1] + " selected"); } }; }),
      fSplash: sc === "splash", fOnboard: sc === "onboard", fAuth: sc === "auth", fHome: sc === "home", fCode: sc === "code", fTrack: sc === "track", fRoute: sc === "route", fNearby: sc === "nearby", fContribute: sc === "contribute", fSaved: sc === "saved", fNotifs: sc === "notifs", fProfile: sc === "profile", fSettings: sc === "settings", fPerm: sc === "perm", fReport: sc === "report", fHelp: sc === "help",
      showTabs: ["home", "code", "nearby", "saved", "profile"].indexOf(sc) >= 0,
      tabs: tabsDef.map((t) => ({ label: t[1], icon: t[2], on: sc === t[0], style: sc === t[0] ? "color:#FFC52F;background:rgba(255,197,47,.16);font-weight:800" : "color:#FFF9ED", go: () => this.tab(t[0]) })),
      s0: st.step === 0, s1: st.step === 1, s2: st.step === 2, title: sl.title, body: sl.body, digits: ["4", "8", "2", "9", "1", "3"],
      nextLabel: st.step < slides.length - 1 ? "Next" : "Get started",
      dots: slides.map((x, i) => ({ style: "height:8px;border-radius:4px;background:var(--text);opacity:" + (i === st.step ? 1 : 0.25) + ";width:" + (i === st.step ? 28 : 8) + "px" })),
      toOnboard: () => { this._started = true; this.setState({ screen: "onboard", step: 0 }); },
      toAuth: () => this.setState({ screen: "auth" }),
      next: () => st.step < slides.length - 1 ? this.setState({ step: st.step + 1 }) : this.setState({ screen: "auth" }),
      back: () => this.back(),
      // auth
      authTitle: st.authStep === "otp" ? "Verify your email" : (st.authStep === "forgot" ? "Forgot password" : (st.authStep === "reset" ? "Reset password" : (isReg ? "Create your account" : "Welcome back"))), isReg, isLogin: !isReg, authStep: st.authStep, otp: st.otp, resetPw: st.resetPw, resetCpw: st.resetCpw, nm: st.nm, em: st.em, pw: st.pw, cpw: st.cpw, authErr: st.authErr, authBtn: st.authLoad ? "Please wait…" : (isReg ? "Register" : "Log in"),
      tabLogin: chip(!isReg), tabReg: chip(isReg),
      setLogin: () => this.setState({ authTab: "login", authStep: "form", authErr: "", cpw: "", otp: "" }), setReg: () => this.setState({ authTab: "reg", authStep: "form", authErr: "", cpw: "", otp: "" }),
      roleUserOn: st.authRole === "user", roleAdminOn: st.authRole === "admin",
      showCode: st.showCode, toggleCode: () => this.setState({ showCode: !st.showCode }),
      adminCode: st.adminCode, onAdminCode: (e) => this.setState({ adminCode: e.target.value }),
      setRoleUser: () => this.setState({ authRole: "user", authErr: "" }), setRoleAdmin: () => this.setState({ authRole: "admin", authErr: "" }),
      onNm: (e) => this.setState({ nm: e.target.value }), onEm: (e) => this.setState({ em: e.target.value }), onPw: (e) => this.setState({ pw: e.target.value }), onCpw: (e) => this.setState({ cpw: e.target.value }), onOtp: (e) => this.setState({ otp: e.target.value.replace(/\D/g, "").slice(0, 6) }), onResetPw: (e) => this.setState({ resetPw: e.target.value }), onResetCpw: (e) => this.setState({ resetCpw: e.target.value }),
      submitAuth: () => {
        if (st.authLoad) return;
        if (!st.em.trim() || !st.pw || (isReg && (!st.nm.trim() || !st.cpw))) { this.setState({ authErr: "Please fill in all fields." }); return; }
        if (isReg && st.authRole === "admin") {
          if (st.pw !== st.cpw) { this.setState({ authErr: "Passwords do not match." }); return; }
          if (st.pw.length < 8) { this.setState({ authErr: "Admin password must be at least 8 characters." }); return; }
          if (!st.adminCode) { this.setState({ authErr: "Enter the admin setup code." }); return; }
          this.setState({ authErr: "", authLoad: true });
          api("/api/admin/register", { body: { name: st.nm.trim(), email: st.em.trim(), password: st.pw, registrationCode: st.adminCode } })
            .then(() => this.setState({ authLoad: false, authTab: "login", authRole: "user", pw: "", cpw: "", adminCode: "" }, () => this.toast("Admin account created. Please log in.")))
            .catch((e) => this.setState({ authLoad: false, authErr: e.status ? e.message : "Cannot reach the server." }));
          return;
        }
        if (isReg && st.pw !== st.cpw) { this.setState({ authErr: "Passwords do not match." }); return; }
        const contact = st.em.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) { this.setState({ authErr: "Enter a valid email address." }); return; }
        if (isReg) {
          if (st.pw.length < 6) { this.setState({ authErr: "Password must be at least 6 characters." }); return; }
          if (!/^[A-Z]/.test(st.pw)) { this.setState({ authErr: "Password first letter must be uppercase." }); return; }
          if (!/[^A-Za-z0-9]/.test(st.pw)) { this.setState({ authErr: "Password must include a special character." }); return; }
        }
        this.setState({ authErr: "", authLoad: true });
        const signIn = ({ user, role, token }) => {
          if (role === "admin") {
            try { window.sessionStorage.setItem("busto-admin-token", token); } catch (e) {}
            window.location.assign("/admin.html");
            return;
          }
          try { window.localStorage.setItem("busto-user", JSON.stringify(user)); } catch (e) {}
          this.setState({ authLoad: false, user: user.name, screen: "home", hist: [], pw: "", otp: "", authStep: "form" });
          this.toast("Signed in");
        };
        api(isReg ? "/api/auth/register/request-otp" : "/api/auth/login", { body: { name: st.nm.trim(), email: contact, password: st.pw } })
          .then((r) => isReg ? this.setState({ authLoad: false, authStep: "otp", otp: "", authErr: "" }) : signIn(r))
          .catch((e) => this.setState({ authLoad: false, authErr: e.status ? e.message : "Cannot reach the server." }));
      },
      verifyAuthOtp: () => {
        if (st.authLoad) return;
        if (!/^\d{6}$/.test(st.otp)) { this.setState({ authErr: "Enter the 6-digit OTP." }); return; }
        this.setState({ authLoad: true, authErr: "" });
        api("/api/auth/register/verify-otp", { body: { email: st.em.trim(), otp: st.otp } })
          .then(() => this.setState({ authLoad: false, authTab: "login", authStep: "form", pw: "", cpw: "", otp: "", authErr: "" }, () => this.toast("Email verified. Account created. Please log in.")))
          .catch((e) => this.setState({ authLoad: false, authErr: e.status ? e.message : "Cannot reach the server." }));
      },
      openForgot: () => this.setState({ authStep: "forgot", authErr: "", otp: "", resetPw: "", resetCpw: "" }),
      requestForgotOtp: () => {
        if (!st.em.trim()) { this.setState({ authErr: "Enter your registered email address." }); return; }
        this.setState({ authLoad: true, authErr: "" });
        api("/api/auth/forgot-password/request-otp", { body: { email: st.em.trim() } })
          .then(() => this.setState({ authLoad: false, authStep: "reset", otp: "" }))
          .catch((e) => this.setState({ authLoad: false, authErr: e.status ? e.message : "Cannot reach the server." }));
      },
      resetPassword: () => {
        if (!/^\d{6}$/.test(st.otp)) { this.setState({ authErr: "Enter the 6-digit OTP." }); return; }
        if (st.resetPw.length < 6 || !/^[A-Z]/.test(st.resetPw) || !/[^A-Za-z0-9]/.test(st.resetPw)) { this.setState({ authErr: "Password needs 6+ characters, an uppercase first letter and a special character." }); return; }
        if (!st.resetPw || st.resetPw !== st.resetCpw) { this.setState({ authErr: "Enter matching new passwords." }); return; }
        this.setState({ authLoad: true, authErr: "" });
        api("/api/auth/forgot-password/reset", { body: { email: st.em.trim(), otp: st.otp, password: st.resetPw } })
          .then(() => this.setState({ authLoad: false, authStep: "form", authTab: "login", pw: "", otp: "", resetPw: "", resetCpw: "" }, () => this.toast("Password reset successfully. Please log in.")))
          .catch((e) => this.setState({ authLoad: false, authErr: e.status ? e.message : "Cannot reach the server." }));
      },
      backAuth: () => this.setState({ authStep: "form", authErr: "", otp: "" }),
      guest: () => { try { window.localStorage.removeItem("busto-user"); } catch (e) {} this.setState({ user: null, screen: "home", hist: [], authErr: "" }); },
      userName: st.user || "Guest", initial: (st.user || "G").charAt(0).toUpperCase(), userKind: st.user ? "Simulated account" : "Guest access",
      showPw: st.showPw, togglePw: () => this.setState({ showPw: !st.showPw }),
      signLabel: st.user ? "Sign out" : "Sign in", logoutLabel: st.user ? "Log out" : "Sign in",
      signOut: () => st.user ? this.setState({ modal: "out" }) : this.setState({ screen: "auth", hist: [] }),
      logOut: () => st.user ? this.setState({ modal: "logout" }) : this.setState({ screen: "auth", hist: [] }),
      confirmOut: () => { this.stopSharing(st.bus); try { window.localStorage.removeItem("busto-user"); } catch (e) {} this.setState({ showPw: false, user: null, inside: false, modal: null, screen: "auth", hist: [], em: "", pw: "" }); },
      // home
      unread, hasUnread: unread > 0, favCount: Object.keys(st.favs).filter((k) => st.favs[k]).length,
      pmText: "Turn on when you are travelling to help track your bus.",
      pmChecked: st.pm, pmStyle: "background:" + (st.pm ? "var(--sw-on)" : "var(--sw-off)"), pmKnob: pmSw.knob,
      togglePm: () => { if (st.pm) { this.stopSharing(st.bus); this.setState({ pm: false }); } else this.setState({ pm: true }); this.toast(st.pm ? "Passenger Mode off. Sharing stopped." : "Passenger Mode on"); },
      inside: st.inside, bus: st.bus || "—", recents: recentCodes.map((c) => this.mk(c)), noRecents: recentCodes.length === 0,
      toNotifs: () => this.go("notifs"), toCode: () => this.tab("code"), toNearby: () => this.tab("nearby"), toSaved: () => this.tab("saved"), toContribute: () => this.go("contribute"), toSettings: () => this.go("settings"), toHelp: () => this.go("help"), toReport: () => this.go("report", { rstate: "form", rErr: "", rtype: null, rtext: "" }), toRoute: () => this.go("route"), toTrack: () => this.back(), toPerm: () => this.go("perm"),
      // code
      code: st.code, onCode: (e) => this.setState({ code: e.target.value.replace(/\D/g, "").slice(0, 6), sstate: "idle", searchResults: null }),
      searchLabel: st.sstate === "loading" ? "Searching…" : "Track bus",
      sstate: st.sstate,
      searchErr: st.sstate === "error" ? `No buses found for “${st.code}”.` : (st.sstate === "empty" ? "Enter the 6-digit bus code." : (st.sstate === "neterr" ? "Cannot reach the server. Try again." : "")),
      search: () => {
        if (st.sstate === "loading") return;
        const q = st.code.trim();
        if (!q) { this.setState({ sstate: "empty", searchResults: [] }); return; } if (BUSES[q]) { this.mk(q).open(); return; }
        this.setState({ sstate: "loading", searchResults: [] });
        api("/api/buses/search?q=" + encodeURIComponent(q)).then((result) => {
          const found = Array.isArray(result.buses) ? result.buses : [];
          const updates = {};
          found.forEach(({ code, ...bus }) => { updates[code] = bus; });
          this.setState({ buses: Object.assign({}, this.state.buses, updates), ps: Object.assign({}, this.state.ps, Object.fromEntries(found.map((bus) => [bus.code, bus.p0 || 0]))), searchResults: found.map((bus) => bus.code), sstate: found.length ? "done" : "error" });
        }).catch(() => this.setState({ sstate: "neterr", searchResults: [] }));
      },
      demoBuses: ["305716", "482913", "771204"].filter((c) => BUSES[c]).map((c) => this.mk(c)), busResults: (st.searchResults === null ? codes : st.searchResults).filter((c) => BUSES[c]).map((c) => this.mk(c)),
      // track
      cb: Object.assign(this.mk(bc), { short: b.short, op: b.op, dur: b.dur, stopsCount: b.stops.length, star: fav ? "★" : "☆", favLabel: fav ? "Remove from favourites" : "Add to favourites",
        statusNote: b.location ? (b.onRoute ? `GPS ${gpsCoordinates} · ${new Date(b.location.updatedAt).toLocaleTimeString()}` : `GPS is outside this route: ${gpsCoordinates}`) : (b.status === "Estimated" ? "Last GPS update is getting old." : "No passenger is sharing from this bus right now."), latitude: Number.isFinite(gpsLatitude) ? gpsLatitude : null, longitude: Number.isFinite(gpsLongitude) ? gpsLongitude : null }),
      routePts: PT.map((q) => q.join(",")).join(" "),
      donePts: PT.slice(0, i0 + 1).concat([[bx, by]]).map((q) => q.join(",")).join(" "),
      mapStops: stopsAll.map((s) => ({ x: PT[s.i][0], y: PT[s.i][1], r: st.sel === s.i ? 12 : 9, fill: st.sel === s.i ? "#FFC52F" : "#FFF9ED", pick: s.pick })),
      showBus: !!b.location, showOffRoute: !!b.location && !b.onRoute, noLoc: !live, mapTitle: "Location unavailable", mapMessage: "No passenger is sharing from this bus right now.",
      // FIX-3: bus no longer bobs up/down; it only moves along the route (animation removed)
      busStyle: "position:absolute;width:40px;height:40px;object-fit:contain;transform:translate(-50%,-50%);left:" + (bx / 358 * 100) + "%;top:" + (by / 300 * 100) + "%;transition:" + tr,
      haloStyle: b.status === "Estimated" ? "position:absolute;width:84px;height:84px;border-radius:42px;border:3px dashed var(--text);transform:translate(-50%,-50%);left:" + (bx / 358 * 100) + "%;top:" + (by / 300 * 100) + "%;transition:" + tr : "display:none",
      hasSel: st.sel != null, sel,
      stops: stopsAll,
      insChecked: st.inside, insStyle: "background:" + (st.inside ? "var(--sw-on)" : "var(--sw-off)"), insKnob: inSw.knob,
      insText: st.inside ? "Sharing your location" : "Off. Share only if you want to.",
      toggleInside: () => {
        if (!st.bus) { this.toast("Open a bus first"); return; }
         if (st.inside) { this.stopSharing(st.bus); this.toast("Sharing stopped"); return; }
        if (!st.perm) { this.setState({ modal: "allow" }); return; }
         this.startSharing(st.bus);
      },
       stopShare: () => { this.stopSharing(st.bus); this.toast("Sharing stopped"); },
      // contribute
      hasBus: !!st.bus, noBus: !st.bus, shareCls,
      shareTag: st.inside ? "" : "color:#FFC52F", shareSm: st.inside ? "" : "color:#FFF9ED",
      shareTitle: st.inside ? "Sharing your location" : "Not sharing", shareSub: st.inside ? "Thank you for helping other passengers." : "Nothing is being sent from your phone.",
       devs: b.contributors || 0, acc: b.location?.accuracy ? Math.round(b.location.accuracy) : "—", lastUpdate: b.location ? new Date(b.location.updatedAt).toLocaleTimeString() : "—",
      // nearby
      nbNoPerm: !st.perm, nbLoading: st.perm && st.nb === "loading", nbList,
      nearby: st.nearbyCodes.map((c) => this.mk(c)), nbFallback, nearbyFallback,
      showNearbyMap: !nbFallback, nearbyLabel: nbFallback ? "BUS STATUS FROM SERVER" : "LIVE GPS LOCATIONS",
      nearbyMapUser: nearbyUser ? nearbyXY(nearbyUser) : null, nearbyMapBuses: nearbyBuses.map((p) => Object.assign({ code: p.code }, nearbyXY(p))),
       refreshNb: () => { this.setState({ nb: "loading" }); this.refreshNearbyFromServer(); },
      askPerm: () => this.setState({ modal: "allow" }),
      // saved
      saved: codes.filter((c) => st.favs[c]).map((c) => this.mk(c)), noSaved: codes.filter((c) => st.favs[c]).length === 0,
      // notifs
      hasNotifs: !st.ncleared, noNotifs: st.ncleared, caughtUp,
       notifs: st.ncleared ? [] : NOTIFS.map((n, i) => ({ title: n[0], text: n[1], style: st.nread[i] ? "opacity:.65" : "border-left-width:8px", read: () => this.persistState({ nread: Object.assign({}, this.state.nread, { [i]: true }) }) })),
       clearNotifs: () => this.persistState({ ncleared: true }),
       restoreNotifs: () => this.persistState({ ncleared: false }),
      // settings
      opts: [["alerts", "Arrival alerts", "Notify me as my bus nears a stop"], ["anon", "Anonymous sharing", "Never show my name to others"], ["saver", "Data saver", "Update the map less often"]].map((o) => { const s = this.sw(st.set[o[0]]); return { label: o[1], desc: o[2], on: st.set[o[0]], style: "background:" + (st.set[o[0]] ? "var(--sw-on)" : "var(--sw-off)"), knob: s.knob, toggle: () => this.toggleSw(o[0]) }; }),
      permText: st.perm ? "Allowed while using the app" : "Not allowed",
      permCls: st.perm ? "" : "dk", permTitle: st.perm ? "Allowed while using the app" : "Not allowed", permBtn: st.perm ? "Revoke permission" : "Allow location",
      permAction: () => { if (st.perm) { this.stopSharing(st.bus); this.setState({ perm: false }); this.toast("Permission revoked. Sharing stopped."); } else this.setState({ modal: "allow" }); },
      modalAllow: st.modal === "allow", modalOut: st.modal === "out" || st.modal === "logout", modalOutLabel: st.modal === "logout" ? "Log out" : "Sign out", closeModal: () => this.setState({ modal: null }),
       allowShare: () => {
         const asked = sc; const share = !!st.bus && asked !== "perm" && asked !== "nearby";
         this.setState({ modal: null, nb: asked === "nearby" ? "loading" : st.nb });
         if (share) this.startSharing(st.bus);
          else if (navigator.geolocation) navigator.geolocation.getCurrentPosition((position) => { this.setState({ perm: true }); if (asked === "nearby") this.refreshNearbyFromServer(position.coords); this.toast("Location allowed"); }, () => this.toast("Could not access your location. Check device permission."), { timeout: 10000 });
         else this.toast("Location is not available on this device");
       },
      denyShare: () => { this.setState({ modal: null }); this.toast("Not shared. You are in control."); },
      // report
      rForm: st.rstate === "form", rLoading: st.rstate === "loading", rDone: st.rstate === "done", rErr: st.rErr, rtext: st.rtext,
      rtypes: ["Wrong location", "Wrong stop", "Wrong arrival time", "Other"].map((l) => ({ label: l, on: st.rtype === l, style: chip(st.rtype === l), pick: () => this.setState({ rtype: l, rErr: "" }) })),
      onRtext: (e) => this.setState({ rtext: e.target.value }),
      sendReport: () => { if (!st.rtype) { this.setState({ rErr: "Choose what is wrong first." }); return; } this.setState({ rstate: "loading" }); api("/api/reports", { body: { bus: st.bus, type: st.rtype, text: st.rtext, user: st.user, email: st.em.trim() } }).then(() => this.setState({ rstate: "done" })).catch((e) => this.setState({ rstate: "form", rErr: e.status ? e.message : "Cannot reach the server." })); },
      // help
      faqs: FAQS.map((q, i) => ({ q: q[0], a: q[1], open: st.faq === i, pick: () => this.setState({ faq: st.faq === i ? -1 : i }) })),
      supportMessage: st.supportMessage,
      onSupportMessage: (e) => this.setState({ supportMessage: e.target.value }),
      contact: () => {
        const message = st.supportMessage.trim();
        if (!message) { this.toast("Please enter your message."); return; }
        api("/api/support", { body: { user: st.user || "Guest", email: st.em.trim(), message } })
          .then(() => this.setState({ supportMessage: "", toast: "Support request sent." }))
          .catch(() => this.toast("Could not send support request."));
      },
      toast: st.toast
    };
  }
  render() {
    const st = this.state;
    if (!Object.keys(st.buses).length) {
      return (
        <div className="app boot">
          <img src="/icon.png" alt="BUSTO" width="96" height="96" />
          <div>{st.loadErr || "Loading BUSTO…"}</div>
          {st.loadErr && <button onClick={() => this.loadBuses()}>Retry</button>}
        </div>
      );
    }
    const v = this.renderVals();
    return (
      <div className="app" style={css(v.themeVars)}>
      {!!v.fSplash && (<div className="sc dk" style={{alignItems: "center", justifyContent: "center", gap: "22px", padding: "32px"}}>
      <img src="/icon.png" alt="BUSTO app icon" style={{width: "176px", height: "176px", objectFit: "contain", display: "block"}} />
      <div style={{fontSize: "44px", fontWeight: "800", letterSpacing: "6px", lineHeight: "1"}}>BUSTO</div>
      <div style={{fontSize: "17px", fontWeight: "500", color: "#FFC52F", textAlign: "center"}}>Live bus tracking for Kerala</div>
      <button className="btn" style={{width: "auto", marginTop: "36px", padding: "0 40px"}} onClick={v.toOnboard}>Get started</button>
      </div>)}
      {!!v.fOnboard && (<div className="sc" style={{padding: "28px 24px 36px"}}>
      <div className="row" style={{justifyContent: "space-between", height: "44px"}}>
      <div className="row" style={{gap: "10px"}}><img src="/icon.png" alt="BUSTO" style={{width: "40px", height: "40px", objectFit: "contain", display: "block"}} /><span style={{fontSize: "18px", fontWeight: "800", letterSpacing: "3px"}}>BUSTO</span></div>
      <button className="bk" style={{width: "auto", padding: "0 8px", fontSize: "15px", fontWeight: "700"}} onClick={v.toAuth}>Skip</button>
      </div>
      <div style={{marginTop: "20px", height: "320px", borderRadius: "32px", background: "#30332B", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: "0"}}>
      {!!v.s0 && (<img src="/icon.png" alt="BUSTO app icon" style={{width: "210px", height: "210px", objectFit: "contain", display: "block"}} />)}
      {!!v.s1 && (<div className="row" style={{gap: "8px"}} aria-hidden="true">
      {v.digits.map((d, _i) => (<div key={_i} style={{width: "42px", height: "62px", borderRadius: "12px", background: "#FFF9ED", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "26px", fontWeight: "800"}}>{d}</div>))}</div>)}
      {!!v.s2 && (<div className="row" style={{gap: "14px", background: "#FFF9ED", padding: "20px 22px", borderRadius: "24px"}} aria-hidden="true"><div><div className="t1">Inside the Bus</div><div className="sm">Optional · you control it</div></div><div className="sw" style={{background: "#30332B"}}><div className="kn" style={{left: "24px", background: "#FFC52F"}}></div></div></div>)}
      </div>
      <div style={{marginTop: "28px", fontSize: "30px", fontWeight: "800", lineHeight: "1.15"}}>{v.title}</div>
      <div style={{marginTop: "12px", fontSize: "16px", fontWeight: "500", lineHeight: "1.5", color: "var(--text2)"}}>{v.body}</div>
      <div style={GROW}></div>
      <div className="row" style={{justifyContent: "space-between"}}>
      <div className="row" style={{gap: "8px"}} aria-hidden="true">{v.dots.map((d, _i) => (<div key={_i} style={css(d.style)}></div>))}</div>
      <button className="btn" style={{width: "auto", padding: "0 36px"}} onClick={v.next}>{v.nextLabel}</button>
      </div>
      </div>)}
      {!!v.fAuth && (<div className="sc">
      <div className="hd"><Logo /></div>
      <div className="bd">
      <div style={{fontSize: "28px", fontWeight: "800", lineHeight: "1.15"}}>{v.authTitle}</div>
      {v.authStep === "form" && (<>
      <div className="row"><button className="chip" style={css(v.tabLogin)} onClick={v.setLogin}>Log in</button><button className="chip" style={css(v.tabReg)} onClick={v.setReg}>Register</button></div>
      {!!v.isReg && (<label className="sm">Name<input className="inp" type="text" value={v.nm} onChange={v.onNm} placeholder="Your name" /></label>)}
      <label className="sm">Email<input className="inp" type="email" name="busto-login-email" autoComplete="email" value={v.em} onChange={v.onEm} placeholder="name@example.com" /></label>
      <label className="sm">Password<div style={{ position: "relative" }}><input className="inp" type={v.showPw ? "text" : "password"} name="busto-login-password" autoComplete="new-password" value={v.pw} onChange={v.onPw} placeholder="••••••••" style={{ paddingRight: "52px" }} /><button type="button" aria-label={v.showPw ? "Hide password" : "Show password"} aria-pressed={v.showPw} onClick={v.togglePw} style={{ position: "absolute", right: "6px", top: "50%", transform: "translateY(-50%)", width: "40px", height: "40px", border: 0, background: "transparent", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: "20px" }}>{v.showPw ? "Hide" : "Show"}</button></div></label>
      {!!v.isReg && <div className="row" style={{gap: "20px"}} role="radiogroup" aria-label="Account role"><label className="sm" style={{display: "flex", alignItems: "center", gap: "6px"}}><input type="radio" name="auth-role" checked={v.roleUserOn} onChange={v.setRoleUser} />User</label><label className="sm" style={{display: "flex", alignItems: "center", gap: "6px"}}><input type="radio" name="auth-role" checked={v.roleAdminOn} onChange={v.setRoleAdmin} />Admin</label></div>}{!!v.isLogin && (<button className="sm" style={{border:0,background:"transparent",color:"var(--text)",textAlign:"left",padding:"4px 0",textDecoration:"underline"}} onClick={v.openForgot}>Forgot password?</button>)}
      {!!v.isReg && !!v.roleAdminOn && (<label className="sm">Admin setup code<div style={{position: "relative"}}><input className="inp" type={v.showCode ? "text" : "password"} value={v.adminCode} onChange={v.onAdminCode} placeholder="Setup code" style={{paddingRight: "52px"}} /><button type="button" aria-label={v.showCode ? "Hide setup code" : "Show setup code"} aria-pressed={v.showCode} onClick={v.toggleCode} style={{position: "absolute", right: "6px", top: "50%", transform: "translateY(-50%)", width: "40px", height: "40px", border: 0, background: "transparent", color: "inherit", display: "flex", alignItems: "center", justifyContent: "center"}}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" />{v.showCode && <path d="M4 4l16 16" />}</svg></button></div></label>)}
      {!!v.isReg && (<label className="sm">Confirm password<input className="inp" type={v.showPw ? "text" : "password"} name="busto-register-confirm-password" autoComplete="new-password" value={v.cpw} onChange={v.onCpw} placeholder="••••••••" /></label>)}
      <button className="btn" onClick={v.submitAuth}>{v.authBtn}</button>
      <button className="btn ol" onClick={v.guest}>Continue as guest</button>
      </>)}
      {v.authStep === "otp" && (<>
        <div className="sm">We sent a 6-digit verification code to {v.em}. The code expires in 10 minutes.</div>
        <label className="sm">Email OTP<input className="inp" inputMode="numeric" maxLength="6" value={v.otp} onChange={v.onOtp} placeholder="Enter 6-digit OTP" /></label>
        <button className="btn" onClick={v.verifyAuthOtp}>{v.authLoad ? "Please wait…" : "Verify OTP"}</button>
        <button className="btn ol" onClick={v.backAuth}>Back</button>
      </>)}
      {v.authStep === "forgot" && (<>
        <div className="sm">Enter your registered email. We will send a password reset OTP.</div>
        <label className="sm">Registered email<input className="inp" type="email" value={v.em} onChange={v.onEm} placeholder="name@example.com" /></label>
        <button className="btn" onClick={v.requestForgotOtp}>Send OTP</button>
        <button className="btn ol" onClick={v.backAuth}>Back to login</button>
      </>)}
      {v.authStep === "reset" && (<>
        <div className="sm">Enter the OTP sent to {v.em}, then choose a new password.</div>
        <label className="sm">Email OTP<input className="inp" inputMode="numeric" maxLength="6" value={v.otp} onChange={v.onOtp} placeholder="Enter 6-digit OTP" /></label>
         <label className="sm">New password<div style={{ position: "relative" }}><input className="inp" type={v.showPw ? "text" : "password"} autoComplete="new-password" value={v.resetPw} onChange={v.onResetPw} placeholder="New password" style={{ paddingRight: "52px" }} /><button type="button" aria-label={v.showPw ? "Hide password" : "Show password"} aria-pressed={v.showPw} onClick={v.togglePw} style={{ position: "absolute", right: "6px", top: "50%", transform: "translateY(-50%)", width: "40px", height: "40px", border: 0, background: "transparent", color: "inherit" }}>{v.showPw ? "Hide" : "Show"}</button></div></label>
        <label className="sm">Confirm new password<div style={{ position: "relative" }}><input className="inp" type={v.showPw ? "text" : "password"} autoComplete="new-password" value={v.resetCpw} onChange={v.onResetCpw} placeholder="Confirm new password" style={{ paddingRight: "52px" }} /><button type="button" aria-label={v.showPw ? "Hide password" : "Show password"} aria-pressed={v.showPw} onClick={v.togglePw} style={{ position: "absolute", right: "6px", top: "50%", transform: "translateY(-50%)", width: "40px", height: "40px", border: 0, background: "transparent", color: "inherit" }}>{v.showPw ? "Hide" : "Show"}</button></div></label>
        <button className="btn" onClick={v.resetPassword}>Reset password</button>
        <button className="btn ol" onClick={v.backAuth}>Back</button>
      </>)}
      {!!v.authErr && (<div className="cd" role="alert" style={YEL}><b>{v.authErr}</b></div>)}
      </div>
      </div>)}
      {!!v.fHome && (<div className="sc">
      <div className="hd"><Logo />
      <button className="bk" aria-label={`Notifications, ${v.unread} unread`} onClick={v.toNotifs} style={{position: "relative"}}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 1112 0c0 6 2 7 2 7H4s2-1 2-7z"></path><path d="M10 20a2 2 0 004 0"></path></svg>{!!v.hasUnread && (<span style={{position: "absolute", top: "4px", right: "2px", minWidth: "18px", height: "18px", borderRadius: "9px", background: "#FFC52F", color: "#30332B", border: "2px solid var(--bg)", fontSize: "10px", fontWeight: "800", display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box"}}>{v.unread}</span>)}</button>
      {/* FIX-1: only ONE sign-out button in the Home header (duplicate removed) */}
      <button className="bk" aria-label={v.logoutLabel} title={v.logoutLabel} onClick={v.logOut}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg></button></div>
      <div className="bd">
      <div style={{fontSize: "28px", fontWeight: "800", lineHeight: "1.15"}}>Hello, {v.userName}.<br />Which bus?</div>
      <div className="cd dk" style={{display: "flex", flexDirection: "column", gap: "12px"}}><div className="tag" style={{color: "#FFC52F"}}>TRACK A BUS</div><input
  className="inp"
  style={{
    textAlign: "center",
    fontSize: "18px",
    fontWeight: "700"
  }}
  	type="text" inputMode="numeric"
  maxLength="6"
  aria-label="6-digit bus code"
  value={v.code}
  onChange={v.onCode}
  onKeyDown={(e) => {
    if (e.key === "Enter") v.search();
  }}
  placeholder="000000"
/><button className="btn" onClick={v.search}>{v.searchLabel}</button>{!!v.searchErr && (
  <div
    role="alert"
    style={{
      fontSize: "13px",
      fontWeight: "700",
      color: "#FFC52F"
    }}
  >
    {v.searchErr}
  </div>
)}
{v.sstate === "done" && v.busResults.map((b) => (
  <button className="cd" key={b.code} onClick={b.open}>
    <div className="row">
      <div style={GROW}>
        <div className="t1">{b.name}</div>
        <div className="sm">{b.code} · {b.route}</div>
        <div className="sm">
          Stops: {(b.stops || []).join(" · ")}
        </div>
      </div>
      <span className="bgx" style={css(b.badgeStyle)}>
        {b.status}
      </span>
    </div>
  </button>
))}<div className="sm" style={{color: "var(--text2)", textAlign: "center"}}>Enter the unique code to find your bus.</div></div>
      <div className="cd"><div className="row"><div style={GROW}><div className="t1">Passenger Mode</div><div className="sm">{v.pmText}</div></div><Sw on={v.pmChecked} label="Passenger Mode" s={v.pmStyle} fn={v.togglePm} k={v.pmKnob} /></div></div>
      {!!v.inside && (<button className="cd" style={YEL} onClick={v.toContribute}><b>Sharing location in bus {v.bus}</b><div className="sm" style={INK}>Tap to manage or stop sharing</div></button>)}
      <div className="row" style={{alignItems: "stretch"}}><button className="cd qc" style={{flex: "1", display: "flex", flexDirection: "column", gap: "12px"}} onClick={v.toNearby}><span style={{width: "40px", height: "40px", borderRadius: "20px", background: "#FFC52F", display: "flex", alignItems: "center", justifyContent: "center"}}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#30332B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"></path><circle cx="12" cy="10" r="2.5"></circle></svg></span><span><span className="t1" style={{display: "block"}}>Nearby</span><span className="sm" style={{display: "block"}}>Buses around you</span></span></button><button className="cd qc" style={{flex: "1", display: "flex", flexDirection: "column", gap: "12px"}} onClick={v.toSaved}><span style={{width: "40px", height: "40px", borderRadius: "20px", background: "#FFC52F", display: "flex", alignItems: "center", justifyContent: "center"}}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#30332B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"></path></svg></span><span><span className="t1" style={{display: "block"}}>Saved</span><span className="sm" style={{display: "block"}}>Your favourite buses</span></span></button></div>
      <div className="tag" style={{marginTop: "4px"}}>RECENT SEARCHES</div>
      {!!v.noRecents && (<div className="cd" style={{borderStyle: "dashed", display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", padding: "24px 16px", textAlign: "center"}}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg><div className="t1">No recent searches yet.</div><div className="sm">Search by bus name, code or route to get started.</div></div>)}
      {v.recents.map((b, _i) => (<button key={_i} className="cd" onClick={b.open}><div className="row"><div style={GROW}><div className="t1">{b.code} · {b.route}</div><div className="sm">{b.name}</div></div><span className="bgx" style={css(b.badgeStyle)}>{b.status}</span></div></button>))}
      </div>
      </div>)}
      <Screen show={v.fCode} back={v.back} title="Bus code">
      <div className="sm">Enter the 6-digit code shown inside the bus.</div>
      <div className="sm">6-digit code</div><input
  className="inp"
  style={{ textAlign: "center", fontSize: "18px", fontWeight: "700", flexShrink: 0 }}
  type="text"
  inputMode="numeric"
  maxLength="6"
  aria-label="6-digit bus code"
  value={v.code}
  onChange={v.onCode}
  onKeyDown={(e) => { if (e.key === "Enter") v.search(); }}
  placeholder="000000"
/>
      <button className="btn" onClick={v.search}>{v.searchLabel}</button>
      {!!v.searchErr && (<div className="cd" role="alert" style={YEL}><b>{v.searchErr}</b></div>)}
      <div className="tag">TRY A DEMO CODE (SIMULATED)</div>
      {v.demoBuses.map((b) => (<button className="cd" key={b.code} onClick={() => v.onCode({ target: { value: b.code } })}><div className="row"><div style={GROW}><div className="t1">{b.code}</div><div className="sm">{b.route}</div></div><span className="bgx" style={css(b.badgeStyle)}>{b.status}</span></div></button>))}
</Screen>
      {!!v.fTrack && (<div className="sc">
      <div className="hd"><button className="bk" aria-label="Back" onClick={v.back}>‹</button><div className="ht">{v.cb.code} · {v.cb.short}</div><button className="bk" aria-label={v.cb.favLabel} aria-pressed={v.cb.fav} onClick={v.cb.toggleFav} style={{fontSize: "26px"}}>{v.cb.star}</button></div>
      <div className="bd" style={{paddingBottom: "24px"}}>
      <div style={{position: "relative", height: "250px", borderRadius: "24px", overflow: "hidden", border: "2px solid var(--border)", flexShrink: "0", background: "var(--map)"}}>
       <svg viewBox="0 0 358 300" preserveAspectRatio="none" style={{width: "100%", height: "100%", display: "block"}} role="img" aria-label="Offline bus route map">
      <path d="M0 90 L358 150 M60 0 L120 300 M250 0 L200 300 M0 230 L358 260" style={{stroke: "var(--road)"}} strokeWidth="10" fill="none"></path>
      <polyline points={v.routePts} fill="none" style={{stroke: "var(--route)"}} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"></polyline>
      <polyline points={v.donePts} fill="none" stroke="#FFC52F" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"></polyline>
      {v.mapStops.map((m, _i) => (<circle key={_i} cx={m.x} cy={m.y} r={m.r} fill={m.fill} style={{stroke: "var(--mapstroke)"}} strokeWidth="4" onClick={m.pick}></circle>))}
      </svg>
       {!!v.showBus && (<><div style={css(v.haloStyle)}></div><img src="/icon.png" alt="Bus position from GPS" style={css(v.busStyle)} /></>)}
       {!!v.showOffRoute && (<div style={{position: "absolute", top: "12px", right: "12px", maxWidth: "230px", background: "var(--map-veil)", border: "1px solid var(--border)", borderRadius: "16px", padding: "10px", boxSizing: "border-box"}}><div className="t1">GPS is outside this route</div><div className="sm">{Number.isFinite(v.cb.latitude) && Number.isFinite(v.cb.longitude) ? `${v.cb.latitude.toFixed(4)}, ${v.cb.longitude.toFixed(4)}` : "GPS coordinates unavailable"}</div><div className="sm">Bus marker shows nearest route point.</div></div>)}
       {!!v.noLoc && (<div style={{position: "absolute", top: "0", left: "0", right: "0", bottom: "0", background: "var(--map-veil)", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "24px", boxSizing: "border-box"}}><div><div className="t1">{v.mapTitle}</div><div className="sm">{v.mapMessage}</div></div></div>)}
      </div>
      <div className="row" style={{flexWrap: "wrap"}}><span className="bgx" style={css(v.cb.badgeStyle)}>{v.cb.status}</span><span className="sm" style={{flex: "1"}}>{v.cb.statusNote}</span></div>
      {!!v.hasSel && (<div className="cd" style={YEL}><div className="tag" style={INK}>SELECTED STOP</div><div className="t1">{v.sel.name}</div><div style={H24}>{v.sel.eta}</div><div className="sm" style={INK}>{v.sel.note}</div></div>)}
      <div className="cd"><div className="row"><div style={GROW}><div className="t1">Passenger Mode</div></div><Sw on={v.pmChecked} label="Passenger Mode" s={v.pmStyle} fn={v.togglePm} k={v.pmKnob} /></div>
      <div className="row" style={{marginTop: "12px"}}><div style={GROW}><div className="t1">Inside the Bus</div><div className="sm">{v.insText}</div></div><Sw on={v.insChecked} label="Inside the Bus" s={v.insStyle} fn={v.toggleInside} k={v.insKnob} /></div></div>
      <div className="tag">BUS STOPS · TAP FOR ARRIVAL</div>
      {v.stops.map((s, _i) => (<button key={_i} className="cd" style={css(s.style)} onClick={s.pick}><div className="row"><div style={GROW} className="t1">{s.name}</div><b>{s.eta}</b></div></button>))}
      <button className="btn dk" onClick={v.toRoute}>Route and all stops</button>
      <button className="btn ol" onClick={v.toContribute}>Contribution</button>
      <button className="btn ol" onClick={v.toReport}>Report</button>
      </div>
      </div>)}
      <Screen show={v.fRoute} back={v.back} title="Route details">
      <div className="cd dk"><div className="tag" style={{color: "#FFC52F"}}>{v.cb.op} · {v.cb.code}</div><div style={{fontSize: "22px", fontWeight: "800", marginTop: "4px"}}>{v.cb.route}</div><div className="sm" style={{color: "#FFF9ED"}}>{v.cb.name} · {v.cb.stopsCount} stops · about {v.cb.dur} min</div><div style={{marginTop: "10px"}}><span className="bgx" style={css(v.cb.badgeStyle)}>{v.cb.status}</span></div></div>
      {!!v.hasSel && (<div className="cd" style={YEL}><div className="tag" style={INK}>ARRIVAL</div><div className="t1">{v.sel.name}: {v.sel.eta}</div><div className="sm" style={INK}>{v.sel.note}</div></div>)}
      <div className="tag">ALL STOPS</div>
      {v.stops.map((s, _i) => (<button key={_i} className="cd" style={css(s.style)} onClick={s.pick}><div className="row"><div style={css(s.dot)}></div><div style={GROW}><div className="t1">{s.name}</div><div className="sm">{s.state}</div></div><b>{s.eta}</b></div></button>))}
      <button className="btn" onClick={v.toTrack}>View on map</button>
</Screen>
      <Screen show={v.fNearby} back={v.back} title="Nearby buses">
       <span className="bgx" style={{background: "var(--sand)", alignSelf: "flex-start"}}>{v.nearbyLabel}</span>
      {!!v.showNearbyMap && !v.nbNoPerm && (<>
      <div className="tag">NEARBY MAP · OFFLINE</div>
      <div style={{position: "relative", height: "230px", borderRadius: "24px", overflow: "hidden", border: "2px solid var(--border)", flexShrink: "0", background: "var(--map)"}}>
      <svg viewBox="0 0 358 300" preserveAspectRatio="none" style={{width: "100%", height: "100%", display: "block"}} role="img" aria-label="Offline nearby map with current GPS positions">
      <path d="M0 70 L358 145 M45 0 L130 300 M275 0 L215 300 M0 240 L358 215 M0 180 L358 45" style={{stroke: "var(--road)"}} strokeWidth="11" fill="none"></path>
      {!!v.nearbyMapUser && (<g><circle cx={v.nearbyMapUser.x} cy={v.nearbyMapUser.y} r="18" fill="none" stroke="#FFC52F" strokeWidth="3" strokeDasharray="5 4"></circle><circle cx={v.nearbyMapUser.x} cy={v.nearbyMapUser.y} r="10" fill="#FFC52F" stroke="#30332B" strokeWidth="3"></circle><text x={v.nearbyMapUser.x} y={v.nearbyMapUser.y + 34} textAnchor="middle" fill="var(--text)" fontSize="12" fontWeight="700">YOU</text></g>)}
      {v.nearbyMapBuses.map((b, _i) => (<React.Fragment key={b.code}><circle cx={b.x} cy={b.y} r="15" fill="#30332B" stroke="#FFC52F" strokeWidth="3"></circle><text x={b.x} y={b.y + 5} textAnchor="middle" fill="#FFC52F" fontSize="10" fontWeight="800">{b.code.slice(-2)}</text></React.Fragment>))}
      </svg>
      </div>
      <div className="sm">Yellow pin: your location · bus markers: recent GPS · offline map</div>
      </>)}
      {!!v.nbNoPerm && (<div className="cd"><div className="t1">Location is off</div><div className="sm" style={{margin: "4px 0 12px"}}>Allow location to see buses near you. BUSTO only uses it while the app is open.</div><button className="btn" onClick={v.askPerm}>Allow location</button></div>)}
      {!!v.nbLoading && (<div className="cd" role="status"><b>Looking for buses near you…</b></div>)}
       {!!v.nbFallback && (<>{v.nearbyFallback.map((b, _i) => (<button key={b.code} className="cd" onClick={b.open}><div className="row"><div style={GROW}><div className="t1">{b.route}</div><div className="sm">{b.code} · {b.dist ? `${b.dist} away` : "Distance unavailable"} · {b.name}</div></div><span className="bgx" style={css(b.badgeStyle)}>{b.status}</span></div></button>))}<button className="btn ol" onClick={v.refreshNb}>Refresh</button></>)}
       {!!v.nbList && (<>{v.nearby.map((b, _i) => (<button key={_i} className="cd" onClick={b.open}><div className="row"><div style={GROW}><div className="t1">{b.route}</div><div className="sm">{b.code} · {b.dist} away · {b.name}</div></div><span className="bgx" style={css(b.badgeStyle)}>{b.status}</span></div></button>))}<button className="btn ol" onClick={v.refreshNb}>Refresh</button></>)}
</Screen>
      <Screen show={v.fContribute} back={v.back} title="GPS contribution">
      {!!v.noBus && (<div className="cd"><div className="t1">No bus selected</div><div className="sm" style={{margin: "4px 0 12px"}}>Enter a bus code first, then turn on Inside the Bus if you are travelling in it.</div><button className="btn" onClick={v.toCode}>Enter bus code</button></div>)}
      {!!v.hasBus && (<>
      <div className={`cd ${v.shareCls}`}><div className="tag" style={css(v.shareTag)}>BUS {v.bus}</div><div style={{fontSize: "24px", fontWeight: "800", marginTop: "4px"}}>{v.shareTitle}</div><div className="sm" style={css(v.shareSm)}>{v.shareSub}</div></div>
      <div className="cd"><div className="row"><div style={GROW}><div className="t1">Inside the Bus</div><div className="sm">Voluntary. Turn off any time.</div></div><Sw on={v.insChecked} label="Inside the Bus" s={v.insStyle} fn={v.toggleInside} k={v.insKnob} /></div></div>
       {!!v.inside && (<><div className="cd"><div className="row" style={{justifyContent: "space-between"}}><span className="sm">Devices contributing</span><b>{v.devs}</b></div><div className="row" style={{justifyContent: "space-between", marginTop: "8px"}}><span className="sm">Latest GPS accuracy</span><b>±{v.acc} m</b></div><div className="row" style={{justifyContent: "space-between", marginTop: "8px"}}><span className="sm">Last update</span><b>{v.lastUpdate}</b></div></div>
      <button className="btn dk" onClick={v.stopShare}>Stop sharing now</button></>)}
      <div className="sm">Your location helps other passengers see this bus. It is used only while sharing is on, and no driver phone or GPS device is needed.</div>
      </>)}
</Screen>
      <Screen show={v.fSaved} back={v.back} title="Saved buses">
      {!!v.noSaved && (<div className="cd"><div className="t1">No saved buses yet</div><div className="sm" style={{margin: "4px 0 12px"}}>Tap the star on a bus to keep it here.</div><button className="btn" onClick={v.toCode}>Find a bus</button></div>)}
      {v.saved.map((b, _i) => (<div key={_i} className="cd"><div className="row"><button style={{flex: "1", border: "0", background: "transparent", textAlign: "left", padding: "0", minHeight: "44px"}} onClick={b.open}><div className="t1">{b.code} · {b.route}</div><div className="sm">{b.name} · {b.status}</div></button><button className="bk" aria-label={`Remove ${b.code} from favourites`} onClick={b.toggleFav} style={{fontSize: "26px"}}>★</button></div></div>))}
</Screen>
      <Screen show={v.fNotifs} back={v.back} title="Notifications">
      {!!v.caughtUp && (<div className="cd"><div className="t1">You are all caught up</div><div className="sm">{v.noNotifs ? "Notifications were cleared. You can show them again." : "Read notifications stay here so you can view them again."}</div></div>)}
      {v.notifs.map((n, _i) => (<button key={_i} className="cd" style={css(n.style)} onClick={n.read}><div className="t1">{n.title}</div><div className="sm">{n.text}</div></button>))}
      {!!v.noNotifs && (<button className="btn ol" onClick={v.restoreNotifs}>Show previous notifications</button>)}
      {!!v.hasNotifs && (<button className="btn ol" onClick={v.clearNotifs}>Clear all</button>)}
</Screen>
      <Screen show={v.fProfile} back={v.back} title="Profile">
      <div className="cd dk row" style={{background: "var(--inv)", color: "var(--inv-text)", border: "2px solid var(--inv-line)"}}><div style={{width: "56px", height: "56px", borderRadius: "28px", background: "#FFC52F", color: "#30332B", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "24px", fontWeight: "800"}}>{v.initial}</div><div><div className="t1">{v.userName}</div><div className="sm" style={{color: "#FFF9ED"}}>{v.userKind}</div></div></div>
      <button className="cd" onClick={v.toSaved}><b>Saved buses</b> · {v.favCount}</button>
      <button className="cd" onClick={v.toNotifs}><b>Notifications</b> · {v.unread} unread</button>
      <button className="cd" onClick={v.toSettings}><b>Settings and privacy</b></button>
      <button className="cd" onClick={v.toHelp}><b>Help and support</b></button>
      <button className="btn dk" onClick={v.signOut}>{v.signLabel}</button>
</Screen>
      <Screen show={v.fSettings} back={v.back} title="Settings and privacy">
      <button className="cd" onClick={v.toAppearance}><div className="row"><div style={GROW}><b>Appearance</b><div className="sm">{v.themeLabel}</div></div><span aria-hidden="true">›</span></div></button>
      {v.opts.map((o, _i) => (<div key={_i} className="cd"><div className="row"><div style={GROW}><div className="t1">{o.label}</div><div className="sm">{o.desc}</div></div><Sw on={o.on} label={o.label} s={o.style} fn={o.toggle} k={o.knob} /></div></div>))}
      <button className="cd" onClick={v.toPerm}><b>Location permission</b><div className="sm">{v.permText}</div></button>
      <div className="cd"><div className="t1">Privacy</div><div className="sm" style={{marginTop: "6px"}}>Location sharing is always your choice and can be stopped at any time. Only an estimated bus position is shown to others, never your name.</div></div>
      <button className="cd" onClick={v.toHelp}><b>Help and support</b></button>
</Screen>
      <Screen show={v.fAppearance} back={v.back} title="Appearance">
      <div className="sm">Choose how BUSTO looks. Changes apply right away to every screen.</div>
      <div role="radiogroup" aria-label="Theme" style={{display: "flex", flexDirection: "column", gap: "12px"}}>
      {v.themeOpts.map((o, _i) => (<button key={_i} className="cd" role="radio" aria-checked={o.on} style={css(o.style)} onClick={o.pick}><div className="row"><span style={css(o.dot)}></span><div style={GROW}><div className="t1">{o.label}</div><div className="sm">{o.desc}</div></div>{!!o.on && (<b style={{fontSize: "13px"}}>Selected</b>)}</div></button>))}
      </div>
      <div className="cd"><div className="tag">PREVIEW</div><div className="t1" style={{marginTop: "4px"}}>{v.themeNote}</div><div className="sm">Yellow stays the BUSTO accent in both themes.</div><div className="row" style={{marginTop: "12px"}}><span className="bgx" style={YEL}>ACCENT</span><span className="bgx" style={{background: "var(--sand)"}}>SURFACE</span></div></div>
</Screen>
      <Screen show={v.fPerm} back={v.back} title="Location permission">
      <div className={`cd ${v.permCls}`}><div className="tag" style={css(v.shareTag)}>STATUS</div><div style={H24}>{v.permTitle}</div></div>
      <div className="cd sm">BUSTO uses your location only when you turn on Inside the Bus, and only while the app is open. You can revoke permission here at any time.</div>
      <button className="btn" onClick={v.permAction}>{v.permBtn}</button>
</Screen>
      <Screen show={v.fReport} back={v.back} title="Report location">
      {!!v.rForm && (<>
      <div className="sm">What is wrong with the location of bus {v.bus}?</div>
      <div className="row" style={{flexWrap: "wrap"}}>{v.rtypes.map((r, _i) => (<button key={_i} className="chip" style={css(r.style)} aria-pressed={r.on} onClick={r.pick}>{r.label}</button>))}</div>
      <label className="sm">Details (optional)<textarea className="inp" style={{height: "110px", padding: "12px"}} value={v.rtext} onChange={v.onRtext} placeholder="Where is the bus really?"></textarea></label>
      {!!v.rErr && (<div className="cd" role="alert" style={YEL}><b>{v.rErr}</b></div>)}
      <button className="btn" onClick={v.sendReport}>Send report</button>
      </>)}
      {!!v.rLoading && (<div className="cd" role="status"><b>Sending report…</b></div>)}
      {!!v.rDone && (<>{/* FIX-2: report success text (was "not sent anywhere") */}<div className="cd" style={YEL}><div className="t1">Thank you</div><div className="sm" style={INK}>Your report was sent successfully.</div></div><button className="btn dk" onClick={v.back}>Back to bus</button></>)}
</Screen>
      <Screen show={v.fHelp} back={v.back} title="Help and support">
      {v.faqs.map((f, _i) => (<button key={_i} className="cd" aria-expanded={f.open} onClick={f.pick}><div className="t1">{f.q}</div>{!!f.open && (<div className="sm" style={{marginTop: "6px"}}>{f.a}</div>)}</button>))}
      <label className="sm">How can we help?
        <textarea className="inp" style={{height: "110px", padding: "12px", marginTop: "7px"}} maxLength={2000} value={v.supportMessage} onChange={v.onSupportMessage} placeholder="Describe your issue or question…"></textarea>
      </label>
      <button className="btn" onClick={v.contact}>Contact support</button>
</Screen>
      {!!v.showTabs && (<nav className="tabs dk" aria-label="Main">
      {v.tabs.map((t, _i) => (<button key={_i} className="tb" style={css(t.style)} aria-current={t.on} onClick={t.go}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.icon}></path></svg>{t.label}</button>))}
      </nav>)}
      {!!v.modalAllow && (<div className="ov" role="dialog" aria-modal="true" aria-label="Share your location"><div className="sh">
      <div style={H24}>Share your location?</div>
      <div className="sm">Your phone's GPS will help estimate where bus {v.bus} is, so other passengers can see it. It is voluntary, and you can stop at any time.</div>
      <button className="btn" onClick={v.allowShare}>Allow while using the app</button>
      <button className="btn ol" onClick={v.denyShare}>Not now</button>
      </div></div>)}
      {!!v.modalOut && (<div className="ov" role="dialog" aria-modal="true" aria-label={v.modalOutLabel}><div className="sh">
      <div style={H24}>{v.modalOutLabel}?</div>
      <div className="sm">Location sharing will stop.</div>
      <button className="btn dk" onClick={v.confirmOut}>{v.modalOutLabel}</button>
      <button className="btn ol" onClick={v.closeModal}>Cancel</button>
      </div></div>)}
      {!!v.toast && (<div role="status" style={{position: "absolute", top: "16px", left: "20px", right: "20px", zIndex: "9", background: "var(--inv)", color: "var(--inv-text)", border: "1px solid var(--inv-line)", borderRadius: "16px", padding: "12px 16px", fontSize: "14px", fontWeight: "700", textAlign: "center"}}>{v.toast}</div>)}
      </div>
    );
  }
}
export default Busto;