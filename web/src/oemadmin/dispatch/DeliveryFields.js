import React from "react";

// The extra delivery details of the Custom Milled Rice Delivery form: way bill, driver licence,
// grade code, bag type, net weight, broken %, last consignment, fine rice.
// `form` / `onChange(patch)` use the API field names (WayBillNo, WayBillDate, DriverLicenseNo, GradeCode,
// BagType, NetWeightMT, BrokenPercent, IsLastConsignment, IsFineRice). `prefix` keeps the element ids unique.
export const BAG_TYPES = ["New", "Once used", "Twice used"];

export const emptyDelivery = {
  DriverLicenseNo: "", WayBillNo: "", WayBillDate: "", GradeCode: "", BagType: "", NetWeightMT: "", BrokenPercent: "",
  IsLastConsignment: false, IsFineRice: false,
};

export const deliveryFromDispatch = (d) => ({
  DriverLicenseNo: d.licenceNo || "", WayBillNo: d.wayBillNo || "", WayBillDate: d.wayBillDate || "", GradeCode: d.gradeCode || "",
  BagType: d.bagType || "", NetWeightMT: d.netWeightMT ?? "", BrokenPercent: d.brokenPercent ?? "",
  IsLastConsignment: !!d.lastConsignment, IsFineRice: !!d.fineRice,
});

export default function DeliveryFields({ form, onChange, prefix }) {
  const id = (k) => `${prefix}-${k}`;
  const set = (k) => (e) => onChange({ [k]: e.target.value });
  return (
    <>
      <div className="col-md-4">
        <label className="tj-label" htmlFor={id("lic")}>Driver licence no.</label>
        <input id={id("lic")} className="form-control" maxLength={30} value={form.DriverLicenseNo} onChange={(e) => onChange({ DriverLicenseNo: e.target.value.toUpperCase() })} />
      </div>
      <div className="col-md-4">
        <label className="tj-label" htmlFor={id("wb")}>Way bill no.</label>
        <input id={id("wb")} className="form-control" maxLength={30} value={form.WayBillNo} onChange={(e) => onChange({ WayBillNo: e.target.value.toUpperCase() })} />
      </div>
      <div className="col-md-4">
        <label className="tj-label" htmlFor={id("wbd")}>Way bill date{form.WayBillNo ? <span className="tj-req"> *</span> : null}</label>
        <input id={id("wbd")} type="date" className="form-control" required={!!form.WayBillNo} value={form.WayBillDate} onChange={set("WayBillDate")} />
      </div>
      <div className="col-md-4">
        <label className="tj-label" htmlFor={id("grade")}>Grade code (variety)</label>
        <input id={id("grade")} className="form-control" maxLength={40} placeholder="e.g. COMMON-SORTEX" value={form.GradeCode} onChange={set("GradeCode")} />
      </div>
      <div className="col-md-4">
        <label className="tj-label" htmlFor={id("bag")}>Bag type</label>
        <select id={id("bag")} className="form-select" value={form.BagType} onChange={set("BagType")}>
          <option value="">Select</option>
          {BAG_TYPES.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </div>
      <div className="col-md-2">
        <label className="tj-label" htmlFor={id("net")}>Net weight (MT)</label>
        <input id={id("net")} type="number" min="0" step="0.001" className="form-control" value={form.NetWeightMT} onChange={set("NetWeightMT")} />
      </div>
      <div className="col-md-2">
        <label className="tj-label" htmlFor={id("brk")}>Broken %</label>
        <input id={id("brk")} type="number" min="0" max="100" step="0.01" className="form-control" value={form.BrokenPercent} onChange={set("BrokenPercent")} />
      </div>
      <div className="col-md-6">
        <div className="form-check">
          <input id={id("last")} type="checkbox" className="form-check-input" checked={!!form.IsLastConsignment} onChange={(e) => onChange({ IsLastConsignment: e.target.checked })} />
          <label className="form-check-label" htmlFor={id("last")}>Last consignment</label>
        </div>
        <small className="tj-muted d-block">Loose rice left in kg counts as one extra bag. Do not include that bag in the number of bags.</small>
      </div>
      <div className="col-md-6">
        <div className="form-check">
          <input id={id("fine")} type="checkbox" className="form-check-input" checked={!!form.IsFineRice} onChange={(e) => onChange({ IsFineRice: e.target.checked })} />
          <label className="form-check-label" htmlFor={id("fine")}>Fine rice</label>
        </div>
      </div>
    </>
  );
}
