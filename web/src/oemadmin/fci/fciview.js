import React, { useState, useEffect, useRef }
from 'react';
import "../../assets/css/admin-page-theme.css";
import ReactDOM from 'react-dom/client';
import Helmet from 'react-helmet';
import { format } from 'date-fns';
import $ from 'jquery';
import Popper from 'popper.js';
import axios from "axios";
import { Link, useLocation, useNavigate  }
from "react-router-dom";
import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';
import './../../assets/css/bootstrap.min.css';
import './../../assets/css/icons.min.css';
import './../../assets/css/app.min.css';
import './../../assets/libs/jquery/jquery.min.js';
import './../../assets/libs/bootstrap/js/bootstrap.bundle.min.js';
import './../../assets/libs/metismenu/metisMenu.min.js';
import './../../assets/libs/simplebar/simplebar.min.js';
import './../../assets/libs/node-waves/waves.min.js';
import './../../assets/libs/apexcharts/apexcharts.min.js';
import './../../assets/js/pages/dashboard.init.js';
//import './../assets/js/app.js';

import SideMenu from  './../../includes/oemadmin/sidemenu';
import TopMenu from  './../../includes/oemadmin/topbar.js';
import ImgError from './../../images/error.png';
import ImgInfo from './../../images/info.png';
import Gears from './../../images/gears.gif';
import {titleCase, increaseErrorID} from './../../common/functions.js';

import CryptoJS from "crypto-js";


function OEMFciView() {

    let API_HOST = localStorage.getItem("API_HOST");
    let API_PORT = localStorage.getItem("API_PORT");
    let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");
    let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
    let current_date = "";
    let current = new Date();
    const userNameLog = (localStorage.getItem("UserName"));
    const adminRoleLog = (localStorage.getItem("AdminRole"));

    const [stateTable, setState] = useState([]);
    const [cityTable, setCity] = useState([]);
    //Client table

    const [fciID, setFciID] = useState('');
    const [fciName, setFciName] = useState('');
    const [adminID, setAdminID] = useState('');
    const [userName, setUserName] = useState('');
    const [password, setPassword] = useState('');
    const [confPassword, setConfPassword] = useState('');
    const [mobileNo, setMobileNo] = useState('');
    const [emailAddress, setEmailAddress] = useState('');
    const [hubName, setHubName] = useState('');
    const [hubShortName, setHubShortName] = useState('');
    const [addressL1, setAddressL1] = useState('');
    const [addressL2, setAddressL2] = useState('');
    const [addressL3, setAddressL3] = useState('');
    const [stateCode, setStateCode] = useState('');
    const [cityCode, setCityCode] = useState('');
    const [status, setStatus] = useState('');
    const [latitude, setLatitude] = useState('');
    const [longitude, setLongitude] = useState('');
    const [locationURL, setLocationURL] = useState('');
    const [addedBy, setAddedBy] = useState('');
    const [addedOn, setAddedOn] = useState('');
    const [updatedBy, setUpdatedBy] = useState('');
    const [updatedOn, setUpdatedOn] = useState('');
    const [openTime, setOpenTime] = useState('');
    const [closeTime, setCloseTime] = useState('');

    const [stateName, setStateName] = useState('');
    const [cityName, setCityName] = useState('');
    
    const [gstNo, setGSTNo] = useState('36AACCC9358G2ZF');


    const history = useNavigate();

    let location = useLocation();
    let paramEid = "";
    if (location.state) {
        paramEid = location.state.aid;
    } else {
        history('/oemfci');
    }


    const[date, setDate] = useState('');
    useEffect(() => {
        current_date = (format(new Date(), DAY_DATE_FORMAT));
        setDate(current_date);
        getHubView();
        const interval = setInterval(() => {
            current_date = (format(new Date(), DAY_DATE_FORMAT));
            setDate(current_date);
        }, 1000);
        return () => clearInterval(interval);
    }, []);


    const getHubView = async (e) => {
        handleShowGears();
        try {

            const response = await axios.get(`http://${API_HOST}:${API_PORT}/fciRoutes/getFCIByFCIID/${paramEid}`);
            setFciID(response.data.FCIID);
            setFciName(response.data.FCIName);
            setMobileNo(response.data.MobileNo);
            setEmailAddress(response.data.EmailAddress);
            setAddressL1(response.data.AddressL1);
            setAddressL2(response.data.AddressL2);
            setAddressL3(response.data.AddressL3);
            setStateCode(response.data.StateCode);
            setCityCode(response.data.CityCode);
            const response1 = await axios.get(`http://${API_HOST}:${API_PORT}/stateRoutes/getStateById/${response.data.StateCode}`);
            //console.log(response1.data.StateName);
            setStateName(response1.data.StateName);
            const response2 = await axios.get(`http://${API_HOST}:${API_PORT}/cityRoutes/getCityByCityCode/${response.data.CityCode}`);
            //console.log(response2.data.StateName);
            setCityName(response2.data.CityName);

            handleCloseGears();
        } catch (e) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMHubView",
                FunctionName: "getHubView",
                Added_On: current
            });
            //console.log(e);
            handleCloseGears();
            console.log(e);
        }
    };


    const [modalState, setModalState] = useState(false);
    const handleShowSucess = () => {
        setModalState("modal-one");
    };
    const handleShowGears = () => {
        setModalState("modal-gears");
    };
    const handleCloseGears = () => {
        setModalState("close");
    };
    const handleShowFailed = () => {
        setModalState("modal-two");
    };
    const handleClose = () => {
        //window.location.reload(false);
        history("/clients");
        setModalState("close");

    };

    const navigate = useNavigate();

    

    const tableElRef = useRef(null);     // HTML element
    const dataTableRef = useRef(null);

    



    return (
            <div>
            
                <Modal animation={false} className="centerModal" show={modalState === "modal-gears"}>
            
                    <Modal.Body className="opacityBg"  >
                        <div className="row g-0">
                            <div className="col-xl-6">
                                <div className="spinner">
                                    <img src={Gears} style={{height: '100px'}} alt="Info Logo" /> 
                                </div>
                            </div>
                            <div className="col-xl-6">
                                <h4 className="mb-3"><span className="text-primary">RFID Asset Management Loading...</span></h4>
                                <div>
                                    Please Wait Loading....
                                </div>
                            </div>
            
                        </div>
                    </Modal.Body>
            
                </Modal>
            
            
            
                <Helmet>
                    <title>View FCI </title>
                </Helmet>
            
                <div  id="layout-wrapper">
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
                                            <h4 className="mb-sm-0 font-size-18">{date}</h4>
            
                                            <div className="page-title-right">
                                                <ol className="breadcrumb m-0">
                                                    <li className="breadcrumb-item"><a href="">Fci</a></li>
                                                    <li className="breadcrumb-item active">Fci [View]</li>
                                                </ol>
                                            </div>
            
                                        </div>
                                    </div>
                                </div>
            
                                <form  autoComplete="off">
                                    <div className="row">
            
                                        <div className="col-lg-12">
                                            <div className="card">
                                                <div className="card-body">
                                                    <h4 className="card-title mb-4">Fci {fciID} Details </h4>
                                                    <div className="row">
            
            
                                                        <div className="col-xl-6">
                                                            <div className="mt-4 mt-xl-3">
                                                                <a href="#" className="text-primary">Fci {fciID} Details</a>
                                                                <h4 className="mt-1 mb-3">{fciName}</h4>
                                                                
            
                                                                <a href="#" className="text-primary">Address</a>
                                                                <p className="text-muted mb-4">{addressL1}</p>
                                                                <p className="text-muted mb-4">{addressL2}</p>
                                                                <p className="text-muted mb-4">{addressL3}</p>
            
                                                                <div className="row mb-3">
                                                                    <div className="col-md-12">
                                                                        <div>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-mobile"></i></i> Mobile No : {mobileNo}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-at"></i></i> Email Address : {emailAddress}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-map"></i></i> State : {stateName}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-map-pin"></i></i> City : {cityName}</p>
            
                                                                        </div>
                                                                    </div>
            
                                                                </div>
            
            
                                                            </div>
                                                        </div>
                                                    </div>
            
            
            
            
            
            
            
                                                </div>
                                            </div>
            
                                        </div>
            
                                    </div>
            
            
                                    
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="rightbar-overlay"></div>
            </div>
            );
}

export default OEMFciView;