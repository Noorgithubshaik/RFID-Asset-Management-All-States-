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


function OEMAdminView() {

    let API_HOST = localStorage.getItem("API_HOST");
    let API_PORT = localStorage.getItem("API_PORT");
    let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");
    let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
    let current_date = "";
    let current = new Date();



    const [role, setRole] = useState('');
    const [userName, setUserName] = useState('');
    const [adminID, setAdminID] = useState('');
    const [employeeID, setEmployeeID] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [mobileNo, setMobileNo] = useState('');
    const [emailAddress, setEmailAddress] = useState('');
    const [companyName, setCompanyName] = useState('');
    const [companyAddress, setCompanyAddress] = useState('');
    const [stateCode, setStateCode] = useState('');
    const [cityCode, setCityCode] = useState('');
    const [status, setStatus] = useState('');

    const [adminPhoto, setAdminPhoto] = useState('');

    const [stateName, setStateName] = useState('');
    const [cityName, setCityName] = useState('');


    const history = useNavigate();

    let location = useLocation();
    let paramEid = "";
    if (location.state) {
        paramEid = location.state.aid;
    } else {
        history('/oemadmin');
    }


    const[date, setDate] = useState('');
    useEffect(() => {
        current_date = (format(new Date(), DAY_DATE_FORMAT));
        setDate(current_date);
        getAdminView();
        const interval = setInterval(() => {
            current_date = (format(new Date(), DAY_DATE_FORMAT));
            setDate(current_date);
        }, 1000);
        return () => clearInterval(interval);
    }, []);


    const getAdminView = async (e) => {
        handleShowGears();
        try {

            //let encryptPass = CryptoJS.AES.encrypt(paramEid, aesKey, aesOptions).ciphertext.toString();
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/adminRoutes/getAdminByUserName/${paramEid}`);
            //setDB_ID(response.data._id);
            setRole(response.data.UserRole);
            setUserName(response.data.UserName);
            setAdminID(response.data.AdminID);
            setEmployeeID(response.data.EmployeeID);

            setFirstName(response.data.FirstName);
            setLastName(response.data.LastName);
            setMobileNo(response.data.MobileNo);
            setEmailAddress(response.data.EmailAddress);
            setCompanyName(response.data.CompanyName);
            setCompanyAddress(response.data.CompanyAddress);
            setStateCode(response.data.StateCode);
            setCityCode(response.data.CityCode);
            setStatus(response.data.Status);
            setAdminPhoto(response.data.AdminPhoto);
            setStateName(response.data.state.StateName);
            //console.log(response2.data.StateName);
            setCityName(response.data.city.CityName);
            handleCloseGears();
        } catch (e) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMAdminView",
                FunctionName: "getAdminView",
                Added_On: current
            });
            console.log(e);
            handleCloseGears();
            console.log(e);
        }
    };


    const [modalState, setModalState] = useState(false);

    const handleShowGears = () => {
        setModalState("modal-gears");
    };
    const handleCloseGears = () => {
        setModalState("close");
    };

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
                                <h4 className="mb-3"><span className="text-primary">Fleet Management</span></h4>
                                <div>
                                    Please Wait Loading....
                                </div>
                            </div>
            
                        </div>
                    </Modal.Body>
            
                </Modal>
            
            
            
                <Helmet>
                    <title>View Users </title>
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
                                                    <li className="breadcrumb-item"><a href="">Profiles</a></li>
                                                    <li className="breadcrumb-item active">User [View]</li>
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
                                                    <h4 className="card-title mb-4">User Details {adminID}</h4>
                                                    <div className="row">
                                                        <div className="col-xl-6">
                                                            <div className="product-detai-imgs">
                                                                <div className="row">
            
                                                                    <div className="col-md-5 offset-md-1 col-sm-7 col-6">
                                                                        <a target='_blank' href={`http://${API_HOST}:${API_PORT}/admin/${adminPhoto}`}>
                                                                            <img height="350px" width="450px" src={`http://${API_HOST}:${API_PORT}/admin/${adminPhoto}`}/>
                                                                        </a>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
            
                                                        <div className="col-xl-6">
                                                            <div className="mt-4 mt-xl-3">
                                                                <a href="#" className="text-primary">User Details {adminID}</a>
                                                                <h4 className="mt-1 mb-3">{firstName} {lastName}</h4>
            
            
                                                                <p className="text-muted mb-4"></p>
            
            
                                                                <div className="row mb-3">
                                                                    <div className="col-md-12">
                                                                        <div>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-id-card"></i></i> Role : {role}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-id-card"></i></i> Employee ID : {employeeID}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-mobile"></i></i> Mobile No : {mobileNo}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-at"></i></i> Email Address : {emailAddress}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-map"></i></i> State : {stateName}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-map-pin"></i></i> City : {cityName}</p>
                                                                            <p className="text-muted"><i className="font-size-16 align-middle text-primary me-1"><i className="fa fa-thumbs-up"></i></i> Status : {status === "1" ? 'Active' : 'Inactive'}</p>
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

export default OEMAdminView;