import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import CryptoJS from "crypto-js";
import "../../assets/css/admin-page-theme.css";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import { aesKey, aesOptions } from "./../../common/functions.js";
import { currentState } from "./../../common/stateConfig.js";

// =====================================================================
// My Profile (ported from the new web's Profile page)
//   left : account details (name, email, mobile)
//   right: change password
// API: GET /profileRoutes/me, POST /profileRoutes/update, POST /profileRoutes/changePassword
// The server knows who is signed in from the login token, so nothing here names the user.
// =====================================================================

const MIN_PASSWORD = 8;
const EMPTY_PASSWORDS = { current: "", next: "", confirm: "" };

// same encryption as the sign-in page (passwords are stored this way)
const encrypt = (s) => CryptoJS.AES.encrypt(s, aesKey, aesOptions).ciphertext.toString();

const styles = `
  .pf-card { border: 1px solid #e9ecef; border-radius: 10px; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
  .pf-card .card-header { background: #fff; border-bottom: 1px solid #e9ecef; padding: 16px 24px; }
  .pf-card h5 { font-size: 16px; font-weight: 700; margin: 0; color: #1f2937; }
  .pf-card .sub { margin: 2px 0 0; font-size: 13px; color: #6b7280; }
  .pf-hero { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; padding: 20px 24px; }
  .pf-avatar { width: 64px; height: 64px; border-radius: 50%; background: #1a4f9c; color: #fff; display: flex;
    align-items: center; justify-content: center; font-size: 24px; font-weight: 700; flex-shrink: 0; }
  .pf-name { font-size: 20px; font-weight: 800; margin: 0; color: #101828; }
  .pf-role { display: inline-block; margin-top: 4px; padding: 2px 10px; border-radius: 12px; background: #eef2ff;
    color: #3b4cca; font-size: 12px; font-weight: 700; }
  .pf-facts { display: flex; gap: 32px; margin: 0 0 0 auto; flex-wrap: wrap; }
  .pf-facts dt { font-size: 12px; color: #6b7280; font-weight: 600; }
  .pf-facts dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; color: #1f2937; }
  .pf-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 6px; display: block; }
  .pf-msg { border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 14px; }
  .pf-msg.err { color: #b42318; background: #fef3f2; border: 1px solid #fecdca; }
  .pf-msg.ok { color: #067647; background: #ecfdf3; border: 1px solid #abefc6; }
`;

const fmtDateTime = (v) => {
  if (!v) return "–";
  const d = new Date(v);
  return isNaN(d) ? "–" : d.toLocaleString("en-IN");
};

const apiError = (e, fallback) => e?.response?.data?.message || (e?.response ? fallback : "Could not reach the server. Check that the backend is running.");

function Profile() {
  const API_HOST = localStorage.getItem("API_HOST");
  const API_PORT = localStorage.getItem("API_PORT");
  const base = `http://${API_HOST}:${API_PORT}/profileRoutes`;

  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({ FirstName: "", LastName: "", EmailAddress: "", MobileNo: "" });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState(null); // { ok, text }

  const [passwords, setPasswords] = useState(EMPTY_PASSWORDS);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoadError("");
      const r = await axios.get(`${base}/me`);
      const p = r.data?.profile;
      setProfile(p);
      setForm({
        FirstName: p?.FirstName || "",
        LastName: p?.LastName || "",
        EmailAddress: p?.EmailAddress || "",
        MobileNo: p?.MobileNo || "",
      });
    } catch (e) {
      setLoadError(apiError(e, "Unable to load your profile."));
    }
  }, [base]);

  useEffect(() => {
    load();
  }, [load]);

  const saveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const r = await axios.post(`${base}/update`, form);
      setProfileMsg({ ok: true, text: r.data?.message || "Profile updated" });
      await load();
    } catch (err) {
      setProfileMsg({ ok: false, text: apiError(err, "Unable to save your profile.") });
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg(null);
    if (passwords.next.length < MIN_PASSWORD) {
      setPasswordMsg({ ok: false, text: `The new password must be at least ${MIN_PASSWORD} characters.` });
      return;
    }
    if (passwords.next !== passwords.confirm) {
      setPasswordMsg({ ok: false, text: "The new passwords do not match." });
      return;
    }
    setSavingPassword(true);
    try {
      const r = await axios.post(`${base}/changePassword`, {
        CurrentPassword: encrypt(passwords.current),
        NewPassword: encrypt(passwords.next),
      });
      setPasswords(EMPTY_PASSWORDS);
      setPasswordMsg({ ok: true, text: `${r.data?.message || "Password changed"}. Use the new password next time you sign in.` });
    } catch (err) {
      setPasswordMsg({ ok: false, text: apiError(err, "Unable to change the password.") });
    } finally {
      setSavingPassword(false);
    }
  };

  const fullName = [profile?.FirstName, profile?.LastName].filter(Boolean).join(" ") || profile?.UserName || "";
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
  const state = currentState();

  return (
    <div>
      <style>{styles}</style>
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
                    <h4 className="mb-0 font-size-18">My Profile</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">Account</li>
                        <li className="breadcrumb-item active">My Profile</li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {loadError && <div className="pf-msg err" role="alert">{loadError}</div>}

              <div className="card pf-card">
                <div className="pf-hero">
                  <span className="pf-avatar">{initials || <i className="fa fa-user"></i>}</span>
                  <div>
                    <h2 className="pf-name">{fullName || (loadError ? "–" : "Loading…")}</h2>
                    <div className="text-muted small">@{profile?.UserName || "…"}</div>
                    {profile?.UserRole && <span className="pf-role">{profile.UserRole}</span>}
                  </div>
                  <dl className="pf-facts">
                    <div>
                      <dt>State</dt>
                      <dd>{state.name}</dd>
                    </div>
                    <div>
                      <dt>Last sign-in</dt>
                      <dd>{fmtDateTime(profile?.LastLogin)}</dd>
                    </div>
                    <div>
                      <dt>Member since</dt>
                      <dd>{fmtDateTime(profile?.Added_On)}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="row">
                <div className="col-lg-6">
                  <div className="card pf-card">
                    <div className="card-header">
                      <h5>Account details</h5>
                      <p className="sub">Shown to other administrators</p>
                    </div>
                    <div className="card-body">
                      {profileMsg && <div className={`pf-msg ${profileMsg.ok ? "ok" : "err"}`} role="status">{profileMsg.text}</div>}
                      <form onSubmit={saveProfile}>
                        <div className="mb-3">
                          <label className="pf-label" htmlFor="pf-user">User name</label>
                          <input id="pf-user" className="form-control" value={profile?.UserName || ""} disabled />
                        </div>
                        {profile?.canEditName !== false && (
                          <div className="row g-3 mb-3">
                            <div className="col-md-6">
                              <label className="pf-label" htmlFor="pf-first">First name</label>
                              <input id="pf-first" className="form-control" required maxLength={50}
                                value={form.FirstName} onChange={(e) => setForm({ ...form, FirstName: e.target.value })} />
                            </div>
                            <div className="col-md-6">
                              <label className="pf-label" htmlFor="pf-last">Last name</label>
                              <input id="pf-last" className="form-control" maxLength={50}
                                value={form.LastName} onChange={(e) => setForm({ ...form, LastName: e.target.value })} />
                            </div>
                          </div>
                        )}
                        <div className="row g-3 mb-3">
                          <div className="col-md-6">
                            <label className="pf-label" htmlFor="pf-email">Email</label>
                            <input id="pf-email" type="email" className="form-control" maxLength={100}
                              value={form.EmailAddress} onChange={(e) => setForm({ ...form, EmailAddress: e.target.value })} />
                          </div>
                          <div className="col-md-6">
                            <label className="pf-label" htmlFor="pf-mobile">Mobile</label>
                            <input id="pf-mobile" className="form-control" maxLength={20} inputMode="tel"
                              value={form.MobileNo} onChange={(e) => setForm({ ...form, MobileNo: e.target.value })} />
                          </div>
                        </div>
                        <button type="submit" className="btn btn-primary" disabled={savingProfile || !profile || profile.hasAccount === false}>
                          {savingProfile ? "Saving…" : "Save changes"}
                        </button>
                        {profile && profile.hasAccount === false && (
                          <p className="text-muted small mt-2 mb-0">This SuperAdmin session has no stored account to edit.</p>
                        )}
                      </form>
                    </div>
                  </div>
                </div>

                <div className="col-lg-6">
                  <div className="card pf-card">
                    <div className="card-header">
                      <h5>Change password</h5>
                      <p className="sub">At least {MIN_PASSWORD} characters</p>
                    </div>
                    <div className="card-body">
                      {passwordMsg && <div className={`pf-msg ${passwordMsg.ok ? "ok" : "err"}`} role="status">{passwordMsg.text}</div>}
                      <form onSubmit={savePassword}>
                        <div className="mb-3">
                          <label className="pf-label" htmlFor="pf-cur">Current password</label>
                          <input id="pf-cur" type="password" className="form-control" autoComplete="current-password" required
                            value={passwords.current} onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} />
                        </div>
                        <div className="mb-3">
                          <label className="pf-label" htmlFor="pf-new">New password</label>
                          <input id="pf-new" type="password" className="form-control" autoComplete="new-password" required minLength={MIN_PASSWORD}
                            value={passwords.next} onChange={(e) => setPasswords({ ...passwords, next: e.target.value })} />
                        </div>
                        <div className="mb-3">
                          <label className="pf-label" htmlFor="pf-confirm">Confirm new password</label>
                          <input id="pf-confirm" type="password" className="form-control" autoComplete="new-password" required
                            value={passwords.confirm} onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })} />
                        </div>
                        <button type="submit" className="btn btn-primary" disabled={savingPassword || !profile || profile.hasAccount === false}>
                          <i className="fa fa-lock me-1"></i>
                          {savingPassword ? "Changing…" : "Change password"}
                        </button>
                      </form>
                    </div>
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

export default Profile;
