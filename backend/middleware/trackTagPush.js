// Records the result of a "push RFID tags against UAN" call on every tag that was sent
// (tagsdata.push_status / push_date / push_message, see config/tagPushColumns.js).
//
// Put in front of the three push routes (mill, godown, FPS). It does not change the
// request or the response: it only watches the JSON the controller sends back.
//   success: true            -> pushed
//   502 (APSCSCL call failed or rejected the data) -> failed, with APSCSCL's message
//   anything else (input errors, ...) -> nothing is recorded, the push never left the server
import { writePushResult } from "../config/tagPushColumns.js";

export const trackTagPush = (source) => (req, res, next) => {
    const items = Array.isArray(req.body?.rfid_data) ? req.body.rfid_data : [];
    if (!items.length) return next();

    const intrfids = items.map((i) => i && (i.intrfid ?? i.InternalID1));
    const extrfids = items.map((i) => i && (i.extrfid ?? i.UniqueSerialNo));
    const uan = req.body?.uan_number || req.body?.uan || "";
    const state = req.stateCode;

    const originalJson = res.json.bind(res);
    res.json = (payload) => {
        try {
            const ok = payload && payload.success === true;
            const failedAtApscscl = res.statusCode === 502;
            if (ok || failedAtApscscl) {
                const message = ok
                    ? `Pushed to APSCSCL (${source}${uan ? `, UAN ${uan}` : ""})`
                    : `${source}: ${payload?.message || "APSCSCL push failed"}`;
                writePushResult({ state, intrfids, extrfids, ok, message }).catch((e) =>
                    console.error("trackTagPush: unable to save the push result:", e.message)
                );
            }
        } catch (e) {
            console.error("trackTagPush:", e.message);
        }
        return originalJson(payload);
    };
    next();
};
