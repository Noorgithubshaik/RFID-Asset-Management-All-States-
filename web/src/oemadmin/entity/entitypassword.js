import React, { useState, useEffect } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import axios from "axios";
import { useNavigate } from "react-router-dom";

import "./../../assets/css/bootstrap.min.css";
import "./../../assets/css/icons.min.css";
import "./../../assets/css/app.min.css";
import "./../../assets/libs/jquery/jquery.min.js";
import "./../../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../../assets/libs/metismenu/metisMenu.min.js";
import "./../../assets/libs/simplebar/simplebar.min.js";
import "./../../assets/libs/node-waves/waves.min.js";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import { getEntitySession, saveEntitySession } from "./../../common/permissions.js";

// Change password for Department / Rice Mill / Godown / MLS Point / FPS users.
// Optional: opened only when the user wants to change the password
// (the password is the PCC code until then).
function EntityPassword() {
  const navigate = useNavigate();
  const api = `http://${localStorage.getItem("API_HOST")}:${localStorage.getItem("API_PORT")}`;
  const session = getEntitySession();

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  // ask the server again: when the office has switched the password check off,
  // or the password was already changed, the user does not have to stay here
  useEffect(() => {
    if (!session.mustChange) return undefined;
    let cancelled = false;
    axios
      .get(`${api}/entityAuthRoutes/me`, { headers: { Authorization: `Bearer ${session.token}` } })
      .then((r) => {
        if (cancelled || !r.data?.user) return;
        if (!r.data.user.MustChangePassword) {
          saveEntitySession(session.token, r.data.user);
          navigate("/entityhome", { replace: true });
        }
      })
      .catch((e) => {
        if (!cancelled && e.response?.status === 401) navigate("/oemlogout", { replace: true });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!current) return setError("Enter your current password");
    if (next.length < 8 || next.length > 50) return setError("New password must be 8 to 50 characters");
    if (!/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) return setError("New password must contain letters and numbers");
    if (next.toLowerCase() === session.userName.toLowerCase()) return setError("New password cannot be the same as your user name");
    if (next === current) return setError("New password must be different from the current one");
    if (next !== confirm) return setError("The new passwords do not match");

    setSaving(true);
    try {
      const r = await axios.post(
        `${api}/entityAuthRoutes/changePassword`,
        { CurrentPassword: current, NewPassword: next },
        { headers: { Authorization: `Bearer ${session.token}` } },
      );
      if (!r.data?.success || !r.data.token) throw Object.assign(new Error(r.data?.message), { response: r });
      saveEntitySession(r.data.token, r.data.user);
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone("Password changed.");
      setTimeout(() => navigate("/entityhome", { replace: true }), 1200);
    } catch (ex) {
      if (ex.response?.status === 401) {
        navigate("/oemlogout", { replace: true });
        return;
      }
      setError(ex.response?.data?.message || "Unable to change the password");
    } finally {
      setSaving(false);
    }
  };

  const type = show ? "text" : "password";

  return (
    <div>
      <Helmet>
        <title>Change Password | {session.label || "RFID"}</title>
      </Helmet>

      <div id="layout-wrapper">
        <header id="page-topbar">
          <TopMenu></TopMenu>
        </header>
        <SideMenu></SideMenu>

        <div className="main-content">
          <div className="page-content">
            <div className="container-fluid">
              <div className="row">
                <div className="col-12">
                  <div className="page-title-box d-sm-flex align-items-center justify-content-between">
                    <h4 className="mb-sm-0 font-size-18">Change Password</h4>
                  </div>
                </div>
              </div>

              <div className="row">
                <div className="col-xl-5 col-lg-7">
                  <div className="card">
                    <form className="card-body" onSubmit={submit} autoComplete="off">
                      {!done && (
                        <div className="alert alert-info">
                          <i className="fa fa-info-circle me-2" />
                          Changing your password is optional.
                          {session.defaultPassword && (
                            <> Your current password is your PCC code (<b>{session.userName}</b>).</>
                          )}
                        </div>
                      )}
                      {done && <div className="alert alert-success">{done}</div>}
                      {error && <div className="alert alert-danger">{error}</div>}

                      <div className="mb-3">
                        <label className="form-label fw-semibold">Current password</label>
                        <input className="form-control" type={type} value={current} autoFocus maxLength={200}
                          onChange={(e) => { setCurrent(e.target.value); setError(""); }} />
                      </div>
                      <div className="mb-3">
                        <label className="form-label fw-semibold">New password</label>
                        <input className="form-control" type={type} value={next} maxLength={50}
                          onChange={(e) => { setNext(e.target.value); setError(""); }} />
                        <small className="text-muted">8 to 50 characters, with letters and numbers. Not your user name.</small>
                      </div>
                      <div className="mb-3">
                        <label className="form-label fw-semibold">Confirm new password</label>
                        <input className="form-control" type={type} value={confirm} maxLength={50}
                          onChange={(e) => { setConfirm(e.target.value); setError(""); }} />
                      </div>
                      <div className="form-check mb-3">
                        <input className="form-check-input" type="checkbox" id="showPw" checked={show}
                          onChange={(e) => setShow(e.target.checked)} />
                        <label className="form-check-label" htmlFor="showPw">Show passwords</label>
                      </div>
                      <button type="submit" className="btn btn-primary w-md" disabled={saving}>
                        <i className="fa fa-save me-1" /> {saving ? "Saving..." : "Change password"}
                      </button>
                      <button type="button" className="btn btn-light ms-2" disabled={saving}
                        onClick={() => navigate("/entityhome")}>
                        Cancel
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default EntityPassword;
