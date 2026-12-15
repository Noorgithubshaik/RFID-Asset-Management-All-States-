import React, { useState, useEffect, useRef  }
from 'react';
import ReactDOM from 'react-dom/client';
import Helmet from 'react-helmet';
import $ from 'jquery';
import { format } from 'date-fns';
import Popper from 'popper.js';
import axios from "axios";
import { Link, useLocation, useNavigate  }
from "react-router-dom";

import './../assets/libs/owl.carousel/assets/owl.carousel.min.css';
import './../assets/libs/owl.carousel/assets/owl.theme.default.min.css';
import './../assets/css/bootstrap.min.css';
import './../assets/css/icons.min.css';
import './../assets/css/app.min.css';
import "./../assets/css/admin-page-theme.css";

import './../assets/libs/jquery/jquery.min.js';
import './../assets/libs/bootstrap/js/bootstrap.bundle.min.js';
import './../assets/libs/metismenu/metisMenu.min.js';
import './../assets/libs/simplebar/simplebar.min.js';
import './../assets/libs/node-waves/waves.min.js';
import './../assets/libs/owl.carousel/owl.carousel.min.js';
import './../assets/js/pages/auth-2-carousel.init.js';

import {increaseErrorID} from './../common/functions.js';
import { clearEntitySession } from './../common/permissions.js';
import AuthLayout, { PORTAL } from './../common/AuthLayout.js';
import { currentState, clearSelectedState } from './../common/stateConfig.js';


function OEMLogoutForm() {
    let API_HOST = localStorage.getItem("API_HOST");
    let API_PORT = localStorage.getItem("API_PORT");
    let DATE_FORMAT = "dd-MM-yyyy kk:mm:ss";
    let DAY_DATE_FORMAT = "EEEE dd-MM-yyyy kk:mm:ss a";

    const history = useNavigate();

    let current = new Date();

    // the token is cleared below, so keep it for these two last calls
    const logoutToken = localStorage.getItem("AUTH_TOKEN") || "";
    // same for the state: "Change state" on the Super Admin page clears it below
    const logoutState = currentState().code;
    const location = useLocation();
    const clearState = !!(location.state && location.state.clearState);
    const getUserLogout = async () => {
        try {
            const headers = { "X-State-Code": logoutState };
            if (logoutToken) headers.Authorization = `Bearer ${logoutToken}`;
            const auth = { headers };
            let tempID = localStorage.getItem("UserLoginID");
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/userLogRoutes/getUserLogById/${tempID}`, auth);
            let DB_Id = response.data._id;
            let current = new Date();
            //increaseID(response.data.UserLogID);
            const response1 = await axios.patch(`http://${API_HOST}:${API_PORT}/userLogRoutes`, {
                _id: DB_Id,
                UserLogID: tempID,
                LogOutDate: current,
            }, auth);
        } catch (ex) {
            console.log(ex);
        }
    }
    // do not remove CLIENT_CLIENTID

    useEffect(() => {
        getUserLogout();
        localStorage.setItem("API_HOST", "");
        localStorage.removeItem("API_HOST");

        localStorage.setItem("API_PORT", "");
        localStorage.removeItem("API_PORT");

        localStorage.setItem("DATE_FORMAT", "");
        localStorage.removeItem("DATE_FORMAT");

        localStorage.setItem("DAY_DATE_FORMAT", "");
        localStorage.removeItem("DAY_DATE_FORMAT");
        
        
        localStorage.setItem("USER_ADMINID", "");
        localStorage.removeItem("USER_ADMINID");
        
        localStorage.setItem("USER_CLIENTID", "");
        localStorage.removeItem("USER_CLIENTID");        

        localStorage.setItem("UserName", "");
        localStorage.removeItem("UserName");

        localStorage.setItem("AdminRole", "");
        localStorage.removeItem("AdminRole");

        localStorage.removeItem("USER_PERMISSIONS");
        localStorage.removeItem("USER_ROLE");
        localStorage.removeItem("USER_USERNAME");
        localStorage.removeItem("OPEN_MENU");

        localStorage.setItem("UserLoginID", "");
        localStorage.removeItem("UserLoginID");

        localStorage.removeItem("USER_PHOTO");
        localStorage.removeItem("USER_PHOTOTYPE");
        localStorage.removeItem("VALID_LOGIN_PATH");
        // entity logins (Department / Rice Mill / Godown / MLS Point / FPS)
        clearEntitySession();
        // SuperAdmin chose "Change state": forget it, the sign-in page asks again
        if (clearState) clearSelectedState();
        // Go straight back to the login page.
        history('/', { replace: true });
    }, []);

    return (
        <AuthLayout>
            <Helmet><title>Signed Out | {PORTAL.product}</title></Helmet>
            <div className="text-center">
                <div className="ap-signout-icon"><i className="mdi mdi-check-circle-outline" /></div>
                <div className="ap-card-head">
                    <h1>You have signed out</h1>
                    <p>Your session has ended and your account is secure.</p>
                </div>
                <button type="button" className="btn btn-primary w-100" onClick={() => history('/')}>
                    <i className="bx bx-log-in-circle me-2" />Sign in again
                </button>
                <div className="ap-note">
                    <i className="bx bx-info-circle" />
                    <span>On a shared or public computer, close the browser to fully end your session.</span>
                </div>
            </div>
        </AuthLayout>
    );
}

export default OEMLogoutForm;