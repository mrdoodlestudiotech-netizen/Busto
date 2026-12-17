import React, { useEffect, useMemo, useState } from "react";

const pages = ["Overview", "Buses", "Users", "Reports", "Support"];
const PAGE_SIZE = 20;
const emptyBusForm = {
  code: "", name: "", route: "", stops: "",
  coordinates: "", operator: "Private", duration: "30"
};

async function request(path, token, body, method) {
  const res = await fetch(path, {
    method: method || (body ? "POST" : "GET"),
    cache: "no-store",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || "Request failed.");
    error.status = res.status;
    throw error;
  }
  return data;
}

const dateText = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available" : date.toLocaleDateString("en-IN");
};

const dateTimeText = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const matches = (values, search) =>
  !search || values.some((value) =>
    String(value || "").toLowerCase().includes(search)
  );

export default function Admin() {
  const [token, setToken] = useState(() => sessionStorage.getItem("busto-admin-token") || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState("login");
  const [registrationCode, setRegistrationCode] = useState("");
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState(null);
  const [page, setPage] = useState("Overview");

  const [busForm, setBusForm] = useState(emptyBusForm);
  const [showBusForm, setShowBusForm] = useState(false);
  const [editingBusCode, setEditingBusCode] = useState("");
  const [busSearch, setBusSearch] = useState("");

  const [requestFilter, setRequestFilter] = useState("Open");
  const [requestSearch, setRequestSearch] = useState("");
  const [requestPage, setRequestPage] = useState(1);
  const [userSearch, setUserSearch] = useState("");
  const [userPage, setUserPage] = useState(1);

  const adminEmail = useMemo(() => {
    try {
      const payload = token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(payload)).email || "";
    } catch { return ""; }
  }, [token]);

  const load = async (activeToken) => {
    if (!activeToken) return;
    setBusy(true);
    setError("");
    try {
      setData(await request("/api/admin/overview", activeToken));
    } catch (err) {
      setError(err.message);
      if (err.status === 401) {
        sessionStorage.removeItem("busto-admin-token");
        setToken("");
        setData(null);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (token) load(token);
  }, [token]);

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(""), 3500);
    return () => clearTimeout(timer);
  }, [success]);

  const authenticate = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const result = await request(
        mode === "register" ? "/api/admin/register" : "/api/admin/login",
        "",
        mode === "register"
          ? { email, password, registrationCode }
          : { email, password }
      );

      if (mode === "register") {
        setMode("login");
        setPassword("");
        setRegistrationCode("");
        setSuccess(result.message);
      } else {
        sessionStorage.setItem("busto-admin-token", result.token);
        setPassword("");
        setToken(result.token);
      }
    } catch (err) {
      setError(mode === "login" && err.status === 401
        ? "Incorrect admin email or password. If this is your first admin account, choose Register."
        : err.message);
    } finally {
      setBusy(false);
    }
  };

  const saveBus = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const stopList = busForm.stops.split(",").map((stop) => stop.trim()).filter(Boolean);
    const pairs = busForm.coordinates.split(";").map((pair) => pair.trim()).filter(Boolean)
      .map((pair) => pair.split(",").map((value) => value.trim()));
    const coordinatesOk = stopList.length >= 2 && pairs.length === stopList.length &&
      pairs.every((pair) => pair.length === 2 &&
        pair.every((value) => value !== "" && Number.isFinite(Number(value))) &&
        Math.abs(Number(pair[0])) <= 90 && Math.abs(Number(pair[1])) <= 180);
    if (!coordinatesOk) {
      setError("Enter at least two stops and one valid latitude,longitude pair for each stop (separated by semicolons) so tracking and ETAs work.");
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        ...busForm,
        code: busForm.code.trim(),
        name: busForm.name.trim(),
        route: busForm.route.trim(),
        stops: busForm.stops.trim(),
        coordinates: busForm.coordinates.trim(),
        duration: Number(busForm.duration)
      };

      await request(
        editingBusCode
          ? `/api/admin/buses/${editingBusCode}`
          : "/api/admin/buses",
        token,
        payload,
        editingBusCode ? "PUT" : "POST"
      );

      setBusForm(emptyBusForm);
      setEditingBusCode("");
      setShowBusForm(false);
      setSuccess(editingBusCode ? "Bus updated." : "Bus added.");
      await load(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const editBus = async (bus) => {
    setBusy(true);
    setError("");
    setSuccess("");

    let latest = bus;
    try {
      latest = await request(`/api/buses/${bus.code}`, token);
    } catch {}

    setEditingBusCode(bus.code);
    setBusForm({
      code: bus.code,
      name: latest.name || bus.name || "",
      route: latest.route || bus.route || "",
      stops: (latest.stops || bus.stops || []).join(", "),
      coordinates: (latest.stopCoords || bus.stopCoords || [])
        .map((point) => point.join(",")).join("; "),
      operator: latest.op || bus.op || "Private",
      duration: String(latest.dur || bus.dur || 30)
    });
    setShowBusForm(true);
    setBusy(false);
  };

  const deleteBus = async (bus) => {
    if (!window.confirm(`Remove ${bus.name} (${bus.code}) from the bus list?`)) return;
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await request(`/api/admin/buses/${bus.code}`, token, null, "DELETE");
      setSuccess("Bus removed.");
      await load(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteUser = async (user) => {
    if (!window.confirm(`Permanently delete ${user.name || user.email} (${user.email})? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await request(`/api/admin/users/${user._id}`, token, null, "DELETE");
      setSuccess("User deleted.");
      await load(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const setRequestStatus = async (kind, row, status) => {
    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await request(`/api/admin/${kind}/${row._id}/status`, token, { status }, "PATCH");
      setSuccess(`${kind === "reports" ? "Report" : "Support request"} marked ${status.toLowerCase()}.`);
      await load(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    sessionStorage.removeItem("busto-admin-token");
    setToken("");
    setData(null);
    setPage("Overview");
  };

  const rows = useMemo(() => {
    if (!data) return [];
    return page === "Buses" ? data.buses
      : page === "Users" ? data.users
      : page === "Reports" ? data.reports
      : page === "Support" ? data.supportRequests : [];
  }, [data, page]);

  const filteredBuses = useMemo(() =>
    (data?.buses || []).filter((bus) =>
      matches([bus.code, bus.name, bus.route], busSearch.trim().toLowerCase())
    ), [data, busSearch]);

  const filteredUsers = useMemo(() =>
    (data?.users || []).filter((user) =>
      matches([user.name, user.email], userSearch.trim().toLowerCase())
    ), [data, userSearch]);

  const userPageCount = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const visibleUsers = filteredUsers.slice((userPage - 1) * PAGE_SIZE, userPage * PAGE_SIZE);

  const requestRows = useMemo(() => {
    const source = page === "Reports" ? data?.reports || [] : data?.supportRequests || [];
    const needle = requestSearch.trim().toLowerCase();

    return source.filter((row) => {
      const status = String(row.status || "Open").toLowerCase();
      const statusMatch = requestFilter === "All" ||
        (requestFilter === "Open" ? status !== "resolved" : status === "resolved");
      return statusMatch && matches(
        [row.bus, row.busName, row.user, row.email, row.type, row.text, row.message], needle
      );
    }).sort((a, b) =>
      (String(a.status || "Open").toLowerCase() === "resolved") -
      (String(b.status || "Open").toLowerCase() === "resolved") ||
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
  }, [data, page, requestFilter, requestSearch]);

  const requestPageCount = Math.max(1, Math.ceil(requestRows.length / PAGE_SIZE));
  const visibleRequestRows = requestRows.slice(
    (requestPage - 1) * PAGE_SIZE, requestPage * PAGE_SIZE
  );

  useEffect(() => {
    if (requestPage > requestPageCount) setRequestPage(requestPageCount);
  }, [requestPage, requestPageCount]);

  useEffect(() => {
    if (userPage > userPageCount) setUserPage(userPageCount);
  }, [userPage, userPageCount]);

  const monthlyStats = useMemo(() => Array.from({ length: 36 }, (_, i) => {
    const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - 35 + i);
    const count = (items) => (items || []).filter(x => x.createdAt &&
      new Date(x.createdAt).getMonth() === date.getMonth() &&
      new Date(x.createdAt).getFullYear() === date.getFullYear()).length;
    return { month: date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
      users: count(data?.users), reports: count(data?.reports), support: count(data?.supportRequests) };
  }).filter((x, i, a) => x.users || x.reports || x.support || i === a.length - 1), [data]);
  const recentActivity = useMemo(() => [
    ...(data?.users || []).map(x => ({ type: "New user", detail: x.name || x.email, date: x.createdAt })),
    ...(data?.reports || []).map(x => ({ type: "New report", detail: x.busName || x.bus || x.type, date: x.createdAt })),
    ...(data?.supportRequests || []).map(x => ({ type: "Support request", detail: x.user || x.email, date: x.createdAt })),
    ...(data?.buses || []).filter(x => x.lastSeen?.updatedAt || x.location?.updatedAt).map(x => ({ type: "Bus GPS updated", detail: x.name || x.code, date: x.location?.updatedAt || x.lastSeen.updatedAt }))
  ].filter(x => x.date && !Number.isNaN(new Date(x.date).getTime()))
    .sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8), [data]);

  if (!token) { window.location.replace("/"); return null; }
  if (!data) return error ? <p style={{ padding: 24 }}>{error} <a href="/">Back to login</a></p> : null;

  const counts = data.counts || {};
  const openSupport = (data.supportRequests || []).filter((row) =>
    String(row.status || "Open").toLowerCase() !== "resolved").length;

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <img className="admin-mark" src="/icon.png" alt="BUSTO" />
          <span>BUSTO</span><span className="admin-tag">ADMIN</span>
        </div>

        <div className="admin-menu-label">MANAGEMENT</div>
        <nav aria-label="Admin sections">
          {pages.map((item) => (
            <button key={item}
              className={page === item ? "admin-nav active" : "admin-nav"}
              onClick={() => {
                setPage(item);
                setRequestPage(1);
                setRequestSearch("");
                setRequestFilter("Open");
                setUserPage(1);
                setUserSearch("");
                setBusSearch("");
              }}>{item}</button>
          ))}
        </nav>

        <div className="admin-sidebar-foot">
          <span>{adminEmail || email || "Administrator"}</span>
          <button className="admin-sidebar-logout" onClick={signOut}>Logout</button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <div className="admin-eyebrow">BUSTO MANAGEMENT</div>
            <h1>{page}</h1>
          </div>
          <button className="admin-refresh" disabled={busy} onClick={() => load(token)}>
            {busy ? "Refreshing..." : "Refresh data"}
          </button>
        </header>

        {error && <div className="admin-error admin-banner" role="alert">{error}</div>}
        {success && <div className="admin-success admin-banner" role="status">{success}</div>}

        {page === "Overview" ? (
          <>
            <div className="admin-stats">
              {[
                ["Registered users", counts.users],
                ["Buses", counts.buses],
                ["Active GPS", counts.activeGps],
                ["Open support", openSupport],
                ["Open reports", counts.openReports]
              ].map(([label, value]) => (
                <article className="admin-stat" key={label}>
                  <span>{label}</span><strong>{value ?? 0}</strong>
                  {label === "Active GPS" && !value &&
                    <small className="admin-stat-hint">{counts.lastGpsAt
                      ? `No live GPS right now · last update ${dateTimeText(counts.lastGpsAt)}`
                      : "No bus has shared GPS yet"}</small>}
                </article>
              ))}
            </div>

            <section className="admin-panel">
              <div className="admin-panel-head"><div><h2>Monthly statistics</h2><p>Last six months</p></div></div>
              <div className="admin-table-wrap"><table><thead><tr><th>Month</th><th>Users</th><th>Reports</th><th>Support</th></tr></thead>
                <tbody>{monthlyStats.map(x => <tr key={x.month}><td>{x.month}</td><td>{x.users}</td><td>{x.reports}</td><td>{x.support}</td></tr>)}</tbody></table></div>
            </section>
            <section className="admin-panel">
              <div className="admin-panel-head"><div><h2>Recent activity</h2><p>Latest recorded updates</p></div></div>
              {recentActivity.length ? <div className="admin-table-wrap"><table><thead><tr><th>Activity</th><th>Details</th><th>Date</th></tr></thead>
                <tbody>{recentActivity.map((x, i) => <tr key={i}><td>{x.type}</td><td>{x.detail || "Not available"}</td><td>{dateText(x.date)}</td></tr>)}</tbody></table></div> : <Empty />}
            </section>
            <section className="admin-panel">
              <div className="admin-panel-head">
                <div><h2>Bus status</h2><p>Live while GPS is fresh; otherwise shows the last known GPS update.</p></div>
                <button onClick={() => setPage("Buses")}>View buses</button>
              </div>
              <BusTable buses={data.buses} compact />
            </section>
          </>
        ) : (
          <section className="admin-panel admin-list-panel">
            <div className="admin-panel-head">
              <div>
                <h2>{page}</h2>
                <p>{page === "Buses"
                  ? "Route coordinates are separate from live GPS. Live GPS appears when a user shares location."
                  : page === "Users" ? `${filteredUsers.length} matching users.`
                  : `${requestRows.length} matching records.`}</p>
              </div>

              {page === "Buses" && (
                <button type="button" onClick={() => {
                  setShowBusForm(!showBusForm);
                  setEditingBusCode("");
                  setBusForm(emptyBusForm);
                  setError("");
                  setSuccess("");
                }}>{showBusForm ? "Cancel" : "Add bus"}</button>
              )}
            </div>

            {page === "Buses" && showBusForm && (
              <form className="admin-bus-form" onSubmit={saveBus}>
                <label>6-digit bus code
                  <input required inputMode="numeric" pattern="[0-9]{6}" maxLength="6"
                    disabled={!!editingBusCode} value={busForm.code}
                    onChange={(e) => setBusForm({ ...busForm, code: e.target.value.replace(/\D/g, "") })} />
                </label>
                <label>Bus name
                  <input required maxLength="100" value={busForm.name}
                    onChange={(e) => setBusForm({ ...busForm, name: e.target.value })} />
                </label>
                <label>Route
                  <input required maxLength="120" placeholder="Starting point - destination"
                    value={busForm.route} onChange={(e) => setBusForm({ ...busForm, route: e.target.value })} />
                </label>
                <label>Stops (comma separated)
                  <input required placeholder="Stop 1, Stop 2" value={busForm.stops}
                    onChange={(e) => setBusForm({ ...busForm, stops: e.target.value })} />
                </label>
                <label>Stop coordinates (required, same order as stops)
                  <input required placeholder="9.5858,76.5234; 9.4454,76.5408"
                    value={busForm.coordinates} onChange={(e) => setBusForm({ ...busForm, coordinates: e.target.value })} />
                </label>
                <label>Operator
                  <input maxLength="80" value={busForm.operator}
                    onChange={(e) => setBusForm({ ...busForm, operator: e.target.value })} />
                </label>
                <label>Trip time (minutes)
                  <input type="number" min="1" max="360" required
                    value={busForm.duration} onChange={(e) => setBusForm({ ...busForm, duration: e.target.value })} />
                </label>
                <div className="admin-bus-form-actions">
                  <button className="admin-primary" disabled={busy}>
                    {busy ? "Saving..." : editingBusCode ? "Save changes" : "Add bus"}
                  </button>
                  <button type="button" className="admin-form-cancel" disabled={busy}
                    onClick={() => {
                      setShowBusForm(false);
                      setEditingBusCode("");
                      setBusForm(emptyBusForm);
                    }}>Cancel</button>
                </div>
              </form>
            )}

            {page === "Buses" && (
              <>
                <div className="admin-request-tools">
                  <input className="admin-search" type="search" value={busSearch}
                    onChange={(e) => setBusSearch(e.target.value)}
                    placeholder="Search bus code, bus name or route"
                    aria-label="Search buses" />
                </div>
                <BusTable buses={filteredBuses} onEdit={editBus} onDelete={deleteBus} />
              </>
            )}

            {page === "Users" && (
              <>
                <div className="admin-request-tools">
                  <input className="admin-search" type="search" value={userSearch}
                    onChange={(e) => {
                      setUserSearch(e.target.value);
                      setUserPage(1);
                    }}
                    placeholder="Search user name or email" aria-label="Search users" />
                </div>
                <UserTable users={visibleUsers} onDelete={deleteUser} />
                <Pagination page={userPage} count={userPageCount}
                  total={filteredUsers.length} label="matching users" onChange={setUserPage} />
              </>
            )}

            {(page === "Reports" || page === "Support") && (
              <>
                <div className="admin-request-tools">
                  <div className="admin-filter-tabs" role="tablist" aria-label="Request status filter">
                    {["Open", "Resolved", "All"].map((filter) => (
                      <button type="button" key={filter}
                        className={requestFilter === filter ? "active" : ""}
                        onClick={() => {
                          setRequestFilter(filter);
                          setRequestPage(1);
                        }}>{filter}</button>
                    ))}
                  </div>
                  <input className="admin-search" type="search" value={requestSearch}
                    onChange={(e) => {
                      setRequestSearch(e.target.value);
                      setRequestPage(1);
                    }}
                    placeholder="Search bus code, user or email" aria-label="Search requests" />
                </div>
                <RequestTable kind={page === "Reports" ? "reports" : "support"}
                  rows={visibleRequestRows} onStatus={setRequestStatus} />
                <Pagination page={requestPage} count={requestPageCount}
                  total={requestRows.length} label="matching records" onChange={setRequestPage} />
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function Pagination({ page, count, total, label, onChange }) {
  return (
    <div className="admin-pagination">
      <span>{total} {label}</span>
      <div>
        <button type="button" disabled={page <= 1}
          onClick={() => onChange((v) => Math.max(1, v - 1))}>Previous</button>
        <span>Page {page} of {count}</span>
        <button type="button" disabled={page >= count}
          onClick={() => onChange((v) => Math.min(count, v + 1))}>Next</button>
      </div>
    </div>
  );
}

function BusTable({ buses = [], onEdit, onDelete, compact = false }) {
  return (
    <div className={`admin-table-wrap ${compact ? "admin-bus-overview" : ""}`}>
      <table>
        <thead><tr>
          <th>Code</th><th>Bus</th><th>Route</th>
          <th>Status</th><th>GPS updated</th>
          {onEdit && <th>Actions</th>}
        </tr></thead>
        <tbody>
          {buses.map((bus) => (
            <tr key={bus.code}>
              <td>{bus.code}</td>
              <td>{bus.name}</td>
              <td>{bus.route}</td>
              <td><span className={`admin-status ${String(bus.status || "").toLowerCase()}`}>
                {bus.status}
              </span></td>
              <td>{bus.location?.updatedAt
                ? dateTimeText(bus.location.updatedAt)
                : bus.lastSeen?.updatedAt
                  ? <>{dateTimeText(bus.lastSeen.updatedAt)} <small className="admin-stat-hint">(last known)</small></>
                  : <span className="admin-stat-hint">No GPS received yet</span>}</td>
              {onEdit && <td className="admin-row-actions">
                <button type="button" onClick={() => onEdit(bus)}>Edit</button>
                <button type="button" className="admin-danger-link"
                  onClick={() => onDelete(bus)}>Delete</button>
              </td>}
            </tr>
          ))}
        </tbody>
      </table>
      {!buses.length && <Empty />}
    </div>
  );
}

function RequestTable({ kind, rows = [], onStatus }) {
  const isReport = kind === "reports";
  const [replyTo, setReplyTo] = useState(null);

  return (
    <div className="admin-table-wrap">
      <table>
        <thead><tr>
          {(isReport ? ["Bus", "Type", "Details", "From", "Received"]
            : ["User", "Email", "Message", "Received"]).map((h) => <th key={h}>{h}</th>)}
          <th>Status</th><th>Actions</th>
        </tr></thead>
        <tbody>
          {rows.map((row) => {
            const status = row.status || "Open";
            return (
              <tr key={row._id}>
                <td>{isReport ? <>
                  <strong>{row.busName || "Bus name unavailable"}</strong>
                  <small className="admin-subline">{row.bus || "Code unavailable"}</small>
                </> : row.user || "Guest"}</td>
                {isReport ? <>
                  <td>{row.type || "Not provided"}</td>
                  <td>{row.text || "No details provided"}</td>
                  <td>{row.user || "Guest"}
                    {row.email && <small className="admin-subline">{row.email}</small>}
                  </td>
                </> : <>
                  <td>{row.email || "Not provided"}</td>
                  <td>{row.message || "No message"}</td>
                </>}
                <td>{dateText(row.createdAt)}</td>
                <td><span className={`admin-request-status ${status.toLowerCase()}`}>{status}</span></td>
                <td className="admin-row-actions">
                  {kind === "support" && row.email && (
                    <button type="button" onClick={() => setReplyTo(row)}>Reply by email</button>
                  )}
                  <button type="button"
                    onClick={() => onStatus(kind, row, status === "Resolved" ? "Open" : "Resolved")}>
                    {status === "Resolved" ? "Reopen" : "Mark resolved"}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && <Empty />}
      {replyTo && (
        <div onClick={() => setReplyTo(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
          <div onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 14, padding: 20, width: 300, maxWidth: "90vw", boxShadow: "0 10px 30px rgba(0,0,0,.25)" }}>
            <h3 style={{ margin: "0 0 4px" }}>Reply using</h3>
            <p style={{ margin: "0 0 14px", fontSize: 13, color: "#6b7068" }}>{replyTo.email}</p>
            {[
              ["Email", `mailto:${encodeURIComponent(replyTo.email)}?subject=${encodeURIComponent("BUSTO support response")}`, undefined],
              ["Chrome (Gmail)", `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(replyTo.email)}&su=${encodeURIComponent("BUSTO support response")}`, "_blank"]
            ].map(([label, href, target]) => (
              <a key={label} href={href} target={target} rel="noreferrer" onClick={() => setReplyTo(null)}
                style={{ display: "block", padding: "11px 14px", marginBottom: 8, border: "1px solid #d7dbd1", borderRadius: 10, color: "#30352d", fontWeight: 700, textDecoration: "none" }}>{label}</a>
            ))}
            <button type="button" onClick={() => setReplyTo(null)}
              style={{ width: "100%", padding: "10px 14px", border: 0, background: "transparent", color: "#6b7068", font: "inherit", fontWeight: 700, cursor: "pointer" }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function UserTable({ users = [], onDelete }) {
  return (
    <div className="admin-table-wrap">
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Joined</th><th>Actions</th></tr></thead>
        <tbody>
          {users.map((user) => (
            <tr key={user._id}>
              <td>{user.name}</td>
              <td>{user.email}</td>
              <td>{dateText(user.createdAt)}</td>
              <td className="admin-row-actions">
                <button type="button" className="admin-danger-link" onClick={() => onDelete(user)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!users.length && <Empty />}
    </div>
  );
}

function Table({ headers, rows }) {
  return (
    <div className="admin-table-wrap">
      <table>
        <thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <Empty />}
    </div>
  );
}

function Empty() {
  return <div className="admin-empty">No records found.</div>;
}