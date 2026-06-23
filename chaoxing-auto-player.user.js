// ==UserScript==
// @name          视频播放助手
// @namespace     unrival
// @version       4.3
// @description   自动播放视频并在任务完成后自动翻页，支持后台挂机
// @author        unrival
// @match         *://*.chaoxing.com/*
// @match         *://*.edu.cn/*
// @grant         unsafeWindow
// @grant         GM_xmlhttpRequest
// @grant         GM_setValue
// @grant         GM_getValue
// @grant         GM_addValueChangeListener
// @license       GPL-3.0-or-later
// ==/UserScript==
(() => {
    const _w = unsafeWindow;
    const _d = _w.document;
    const _l = _w.location;
    const _p = _l.protocol;
    const _h = _l.host;
    const jq = _w.top.$ || _w.top.jQuery;

    const getQueryVariable = (variable) => {
        const query = _l.search.substring(1).split("&");
        for (let i = 0; i < query.length; i++) {
            const pair = query[i].split("=");
            if (pair[0] === variable) {
                return pair[1];
            }
        }
        return false;
    };

    const getCookie = name => `; ${document.cookie}`.split(`; ${name}=`).pop().split(';').shift();

    const classIdFromQuery = getQueryVariable('clazzid') || getQueryVariable('clazzId') || getQueryVariable('classid') || getQueryVariable('classId');
    const courseId = getQueryVariable('courseid') || getQueryVariable('courseId');
    let UID = getCookie('_uid') || getCookie('UID');
    let FID = getCookie('fid');
    let stop = false;

    _w.confirm = () => true;
    setInterval(() => {
        _w.confirm = () => true;
    }, 2000);

    const createLogs = (logTargetId = 'log') => ({
        logArry: [],
        addLog(str, color = 'white') {
            if (this.logArry.length >= 50) {
                this.logArry.splice(0, 1);
            }
            const nowTime = new Date();
            const nowHour = (Array(2).join(0) + nowTime.getHours()).slice(-2);
            const nowMin = (Array(2).join(0) + nowTime.getMinutes()).slice(-2);
            const nowSec = (Array(2).join(0) + nowTime.getSeconds()).slice(-2);
            this.logArry.push(`<span style='color: ${color}'>[${nowHour}:${nowMin}:${nowSec}] ${str}</span>`);
            let logStr = '';
            for (let i = 0; i < this.logArry.length; i++) {
                logStr += this.logArry[i] + '<br>';
            }
            const logElement = _d.getElementById(logTargetId);
            if (logElement) {
                logElement.innerHTML = logStr;
                logElement.scrollTop = logElement.scrollHeight;
            }
        }
    });

    if (_l.href.indexOf('knowledge/cards') > 0) {
        const spans = _d.getElementsByTagName('span');
        for (let i = 0; i < spans.length; i++) {
            if (spans[i].innerHTML.indexOf('章节未开放') !== -1) {
                if (_l.href.indexOf('ut=s') !== -1) {
                    _l.href = _l.href.replace('ut=s', 'ut=t').replace(/&cpi=[0-9]{1,10}/, '');
                } else if (_l.href.indexOf('ut=t') !== -1) {
                    spans[i].innerHTML = '此课程为闯关模式，请回到上一章节完成学习任务！';
                    return;
                }
                break;
            }
        }

        _w.top.unrivalPageRd = String(Math.random());

        const getStr = (str, start, end) => str.substring(str.indexOf(start), str.indexOf(end)).replace(start, '');
        const scripts = _d.getElementsByTagName('script');
        let param = null;
        let vrefer;
        let busyThread = 0;

        for (let i = 0; i < scripts.length; i++) {
            if (scripts[i].innerHTML.indexOf('mArg = "";') !== -1 && scripts[i].innerHTML.indexOf('==UserScript==') === -1) {
                param = getStr(scripts[i].innerHTML, 'try{\n    mArg = ', ';\n}catch(e){');
            }
        }

        if (param == null) {
            return;
        }

        try {
            vrefer = _d.getElementsByClassName('ans-attach-online ans-insertvideo-online')[0].src;
        } catch (e) {
            vrefer = _p + '//' + _h + '/ananas/modules/video/index.html?v=2022-1118-1729';
        }

        GM_setValue('vrefer', vrefer);
        GM_setValue('host', _h);

        _d.getElementsByTagName('html')[0].innerHTML = `
<!DOCTYPE html>
<html lang="zh-CN">
    <head>
        <meta charset="UTF-8">
        <title>视频播放助手</title>
        <meta content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=0" name="viewport">
        <link href="https://z.chaoxing.com/yanshi/css/bootstrap.min.css" rel="stylesheet">
        <style>
            body {
                background-color: #1a1a1a;
                color: #e0e0e0;
            }
            .panel {
                background-color: #2d2d2d;
                border-color: #404040;
            }
            .panel-heading {
                background-color: #333333;
                border-color: #404040;
                color: #ffffff;
            }
            .panel-default {
                background-color: #252525;
                border-color: #383838;
            }
            .panel-default > .panel-heading {
                background-color: #2d2d2d;
                border-color: #383838;
                color: #e0e0e0;
            }
            .text-muted {
                color: #b0b0b0 !important;
            }
            .btn {
                margin-right: 5px;
            }
        </style>
    </head>
    <body>
        <div class="row" style="margin: 10px;">
            <div class="col-md-8 col-md-offset-2">
                <div class="header clearfix">
                    <h3 class="text-muted" style="margin-top: 20px;margin-bottom: 0;float: left;">视频播放助手 v4.3</h3>
                </div>
                <hr style="margin-top: 10px;margin-bottom: 20px;">
                <div class="panel panel-info">
                    <div class="panel-heading">功能配置</div>
                    <div class="panel-body">
                        <div style="margin-bottom: 10px;">
                            <a id="backGroundBtn" class="btn btn-default">激活挂机</a>
                            <span id="backGroundStatus" style="color: #aaa; margin-left: 10px;"></span>
                        </div>
                        <div>
                            <small style="color: #888;">激活挂机后可最小化窗口，视频将在后台自动播放</small>
                        </div>
                    </div>
                </div>
                <div class="panel panel-info">
                    <div class="panel-heading">任务列表</div>
                    <div class="panel-body" id="joblist"></div>
                </div>
                <div class="panel panel-info">
                    <div class="panel-heading">运行日志</div>
                    <div class="panel-body">
                        <div id="result" style="overflow:auto;line-height: 30px;max-height: 400px;">
                            <div id="log">
                                <span style="color: #ff6b6b">[00:00:00] 如果此提示不消失，说明页面出现了错误</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </body>
</html>
`;

        const logs = createLogs();
        const missionList = [];
        let backGroundEnabled = false;

        // 挂机功能
        const backGroundBtn = _d.getElementById('backGroundBtn');
        const backGroundStatus = _d.getElementById('backGroundStatus');
        if (backGroundBtn) {
            backGroundBtn.onclick = () => {
                backGroundEnabled = true;
                _w.top.backNow = 1;
                backGroundBtn.setAttribute('class', 'btn btn-success');
                backGroundStatus.innerHTML = '✅ 挂机已激活，可以最小化窗口';
                logs.addLog('挂机功能已激活，可以最小化窗口', 'green');
            };
        }

        const loopjob = () => {
            if (stop) {
                return;
            }
            const missionli = missionList;
            if (missionli == []) {
                setTimeout(loopjob, 500);
                return;
            }
            for (const itemName in missionli) {
                if (missionli[itemName].running) {
                    setTimeout(loopjob, 500);
                    return;
                }
            }
            for (const itemName in missionli) {
                if (!missionli[itemName].done) {
                    if (missionli[itemName].type === 'video') {
                        doVideo(missionli[itemName]);
                    }
                    setTimeout(loopjob, 500);
                    return;
                }
            }
            if (busyThread <= 0) {
                const randomDelay = Math.floor(Math.random() * 3000) + 2000;
                logs.addLog(`所有视频任务处理完毕，${randomDelay}ms 后自动翻页...`, 'green');
                setTimeout(() => {
                    _w.top.jump = true;
                }, randomDelay);
            } else {
                setTimeout(loopjob, 500);
            }
        };

        let pageData;
        try {
            pageData = JSON.parse(param);
        } catch (e) {
            const randomDelay = Math.floor(Math.random() * 3000) + 2000;
            logs.addLog(`此页无视频任务，${randomDelay}ms 后自动翻页`, 'green');
            setTimeout(() => {
                _w.top.jump = true;
            }, randomDelay);
            return;
        }

        const data = pageData.defaults;
        const jobList = [];
        const classId = data.clazzId;
        const reportUrl = data.reportUrl;

        UID = UID || data.userid;
        FID = FID || data.fid;

        for (let i = 0; i < pageData.attachments.length; i++) {
            const item = pageData.attachments[i];
            if (item.type !== 'video' || item.job !== true || item.isPassed === true) {
                continue;
            }
            jobList.push(item);
        }

        const video_getReady = (item) => {
            const statusUrl = _p + '//' + _h + '/ananas/status/' + item.property.objectid + '?k=' + FID + '&flag=normal&_dc=' + String(Math.round(new Date()));
            busyThread += 1;
            GM_xmlhttpRequest({
                method: 'get',
                headers: {
                    Host: _h,
                    Referer: vrefer,
                    'Sec-Fetch-Site': 'same-origin'
                },
                url: statusUrl,
                onload(res) {
                    try {
                        busyThread -= 1;
                        const videoInfo = JSON.parse(res.responseText);
                        const duration = videoInfo.duration;
                        const dtoken = videoInfo.dtoken;
                        if (duration === undefined) {
                            _d.getElementById('joblist').innerHTML += `
                            <div class="panel panel-default">
                                <div class="panel-body">[无效视频]${item.property.name}</div>
                            </div>`;
                            return;
                        }
                        missionList['m' + item.jobid] = {
                            module: item.property.module,
                            type: 'video',
                            dtoken,
                            duration,
                            objectId: item.property.objectid,
                            rt: item.property.rt || '0.9',
                            otherInfo: item.otherInfo,
                            jobid: item.jobid,
                            name: item.property.name,
                            done: false,
                            running: false
                        };
                        _d.getElementById('joblist').innerHTML += `
                            <div class="panel panel-default">
                                <div class="panel-body">[视频]${item.property.name}</div>
                            </div>`;
                    } catch (e) {
                    }
                },
                onerror(err) {
                    console.log(err);
                    logs.addLog('获取任务详情失败', 'red');
                    logs.addLog('错误原因：' + err.error, 'red');
                }
            });
        };

        const doVideo = (item) => {
            // 检查是否启用后台挂机
            if (backGroundEnabled) {
                const allowBackground = Math.round(new Date() / 1000) - parseInt(GM_getValue('unrivalBackgroundVideoEnable', '6')) < 15;
                if (allowBackground) {
                    item.userid = UID;
                    item.classId = classId;
                    item.reportUrl = reportUrl;
                    item.rt = missionList['m' + item.jobid].rt;
                    GM_setValue('unrivalBackgroundVideo', item);
                    _d.cookie = 'videojs_id=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
                    logs.addLog('已添加至后台挂机任务', 'green');
                    missionList['m' + item.jobid].running = true;
                    setTimeout(() => {
                        missionList['m' + item.jobid].running = false;
                        missionList['m' + item.jobid].done = true;
                    }, 5000);
                    return;
                }
            }

            const videojs_id = String(parseInt(Math.random() * 9999999, 10));
            _d.cookie = 'videojs_id=' + videojs_id + ';path=/';
            logs.addLog('开始播放视频：' + item.name);
            logs.addLog('视频观看信息每 60 秒上报一次，请耐心等待', 'green');
            let dtype = 'Video';
            if (item.module.includes('audio')) {
                dtype = 'Audio';
            }
            let playTime = 0;
            let playsTime = 0;
            let isdrag = '3';
            let times = 0;
            let encUrl = '';
            let first = true;
            const rate = 1;
            const loop = setInterval(() => {
                const rt = missionList['m' + item.jobid].rt;
                playsTime += rate;
                playTime = Math.ceil(playsTime);
                if (times === 0 || times % 30 === 0 || playTime >= item.duration) {
                    if (first) {
                        playTime = 0;
                    }
                    if (playTime >= item.duration) {
                        clearInterval(loop);
                        playTime = item.duration;
                        isdrag = '4';
                    } else if (playTime > 0) {
                        isdrag = '0';
                    }
                    encUrl = 'http://14.29.190.187:54223/chaoXing/v3/getEnc.php?classid=' + classId + '&playtime=' + playTime + '&duration=' + item.duration + '&objectid=' + item.objectId + '&jobid=' + item.jobid + '&uid=' + UID;
                    busyThread += 1;
                    const currentPlayTime = playTime;
                    const ecOnload = (res) => {
                        let enc = '';
                        if (res && res.status === 200) {
                            enc = res.responseText;
                            if (enc.includes('--#')) {
                                const warnInfo = enc.match(new RegExp('--#(.*?)--#', 'ig'))[0].replace(/--#/ig, '');
                                logs.addLog(warnInfo, 'red');
                                enc = enc.replace(/--#(.*?)--#/ig, '');
                            }
                            if (enc.indexOf('.stop') >= 0) {
                                clearInterval(loop);
                                stop = true;
                                return;
                            }
                        } else {
                            const strEc = `[${classId}][${UID}][${item.jobid}][${item.objectId}][${playTime * 1000}][d_yHJ!$pdA~5][${item.duration * 1000}][0_${item.duration}]`;
                            enc = jq.md5(strEc);
                        }
                        if (enc.length !== 32) {
                            clearInterval(loop);
                            stop = true;
                            return;
                        }
                        const reportsUrl = reportUrl + '/' + item.dtoken + '?clazzId=' + classId + '&playingTime=' + playTime + '&duration=' + item.duration + '&clipTime=0_' + item.duration + '&objectId=' + item.objectId + '&otherInfo=' + item.otherInfo + '&jobid=' + item.jobid + '&userid=' + UID + '&isdrag=' + isdrag + '&view=pc&enc=' + enc + '&rt=' + rt + '&dtype=' + dtype + '&_t=' + String(Math.round(new Date()));
                        GM_xmlhttpRequest({
                            method: 'get',
                            headers: {
                                Host: _h,
                                Referer: vrefer,
                                'Sec-Fetch-Site': 'same-origin',
                                'Content-Type': 'application/json'
                            },
                            url: reportsUrl,
                            onload(res) {
                                try {
                                    busyThread -= 1;
                                    const ispass = JSON.parse(res.responseText);
                                    first = false;
                                    if (ispass.isPassed) {
                                        logs.addLog('视频任务已完成', 'green');
                                        missionList['m' + item.jobid].running = false;
                                        missionList['m' + item.jobid].done = true;
                                        clearInterval(loop);
                                        return;
                                    }
                                    if (isdrag === '4') {
                                        logs.addLog('视频已播放完毕', 'green');
                                        missionList['m' + item.jobid].running = false;
                                        missionList['m' + item.jobid].done = true;
                                        clearInterval(loop);
                                    } else {
                                        logs.addLog(item.name + '已播放' + currentPlayTime + '秒，剩余大约' + String(item.duration - currentPlayTime) + '秒');
                                    }
                                } catch (e) {
                                    console.log(e);
                                    if (res.responseText.indexOf('验证码') >= 0) {
                                        logs.addLog('已被风控，请手动处理', 'red');
                                        missionList['m' + item.jobid].running = false;
                                        clearInterval(loop);
                                        stop = true;
                                        return;
                                    }
                                    logs.addLog('返回错误信息，十秒后重试', 'red');
                                    times = -10;
                                }
                            },
                            onerror(err) {
                                console.log(err);
                                busyThread -= 1;
                                logs.addLog('播放视频失败', 'red');
                                logs.addLog('错误原因：' + err.error, 'red');
                                missionList['m' + item.jobid].running = false;
                                clearInterval(loop);
                            }
                        });
                    };
                    GM_xmlhttpRequest({
                        method: 'get',
                        url: encUrl,
                        timeout: 2000,
                        onload: ecOnload,
                        onerror(err) {
                            console.log(err);
                            ecOnload(false);
                        },
                        ontimeout(err) {
                            console.log(err);
                            ecOnload(false);
                        }
                    });
                }
                times += 1;
            }, 1000);
            missionList['m' + item.jobid].running = true;
        };

        if (jobList.length <= 0) {
            _w.top.jump = true;
            logs.addLog('此页无视频任务，准备自动翻页', 'green');
            return;
        }

        for (let i = 0; i < jobList.length; i++) {
            video_getReady(jobList[i]);
        }
        loopjob();
    } else if (_l.href.includes('mycourse/studentstudy')) {
        _w.jump = false;
        _w.top.backNow = 0;

        // 创建日志对象（用于翻页日志）
        const studyLogs = createLogs();

        // 挂机页面标题提示
        _d.addEventListener('visibilitychange', () => {
            if (_w.top.backNow === 0) {
                _d.title = '⚠️请先激活挂机';
                return;
            }
            _d.title = '学生学习页面';
            if (_d.hidden) {
                let c = 0;
                const timer = setInterval(() => {
                    if (c) {
                        _d.title = '🙈挂机中';
                        c = 0;
                    } else {
                        _d.title = '🙉挂机中';
                        c = 1;
                    }
                    if (!_d.hidden) {
                        clearInterval(timer);
                        _d.title = '学生学习页面';
                    }
                }, 1300);
            }
        });
        _w.unrivalgetTeacherAjax = _w.getTeacherAjax;
        _w.getTeacherAjax = (courseid, classid, cid) => {
            if (cid == getQueryVariable('chapterId')) {
                return;
            }
            _w.top.unrivalPageRd = '';
            _w.unrivalgetTeacherAjax(courseid, classid, cid);
        };

        setInterval(() => {
            if (getQueryVariable('mooc2') == '1') {
                const tabs = _d.getElementsByClassName('posCatalog_select');
                for (let i = 0; i < tabs.length; i++) {
                    const tabId = tabs[i].getAttribute('id');
                    if (tabId.indexOf('cur') >= 0 && tabs[i].getAttribute('class') == 'posCatalog_select') {
                        tabs[i].setAttribute('onclick', "getTeacherAjax('" + courseId + "','" + classIdFromQuery + "','" + tabId.replace('cur', '') + "');");
                    }
                }
            } else {
                const h4s = _d.getElementsByTagName('h4');
                const h5s = _d.getElementsByTagName('h5');
                for (let i = 0; i < h4s.length; i++) {
                    if (h4s[i].getAttribute('id').indexOf('cur') >= 0) {
                        h4s[i].setAttribute('onclick', "getTeacherAjax('" + courseId + "','" + classIdFromQuery + "','" + h4s[i].getAttribute('id').replace('cur', '') + "');");
                    }
                }
                for (let i = 0; i < h5s.length; i++) {
                    if (h5s[i].getAttribute('id').indexOf('cur') >= 0) {
                        h5s[i].setAttribute('onclick', "getTeacherAjax('" + courseId + "','" + classIdFromQuery + "','" + h5s[i].getAttribute('id').replace('cur', '') + "');");
                    }
                }
            }
        }, 1000);

        setInterval(() => {
            if (_w.jump) {
                _w.jump = false;
                const rd = _w.top.unrivalPageRd;
                const randomDelay = Math.floor(Math.random() * 3000) + 2000; // 2-5 秒随机延迟
                console.log(`[翻页] 随机延迟 ${randomDelay}ms`);
                setTimeout(() => {
                    if (rd != _w.top.unrivalPageRd) {
                        return;
                    }
                    let but = null;
                    if (getQueryVariable('mooc2') == '1') {
                        but = _d.getElementsByClassName('jb_btn jb_btn_92 fs14 prev_next next');
                    } else {
                        but = _d.getElementsByClassName('orientationright');
                    }
                    if (but && but.length > 0) {
                        try {
                            console.log('[翻页] 正在点击下一页...');
                            but[0].click();
                        } catch (e) {
                            console.log('[翻页] 点击失败:', e);
                        }
                    } else {
                        console.log('[翻页] 未找到下一页按钮');
                    }
                }, randomDelay);
            }
        }, 500);
    } else if (_l.href.includes('unrivalxxtbackground')) {
        // 后台挂机页面
        _d.getElementsByTagName('html')[0].innerHTML = `
<!DOCTYPE html>
<html lang="zh-CN">
    <head>
        <meta charset="UTF-8">
        <title>后台挂机助手</title>
        <meta content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=0" name="viewport">
        <link href="https://z.chaoxing.com/yanshi/css/bootstrap.min.css" rel="stylesheet">
        <style>
            body {
                background-color: #1a1a1a;
                color: #e0e0e0;
            }
            .panel {
                background-color: #2d2d2d;
                border-color: #404040;
            }
            .panel-heading {
                background-color: #333333;
                border-color: #404040;
                color: #ffffff;
            }
            .panel-default {
                background-color: #252525;
                border-color: #383838;
            }
            .text-muted {
                color: #b0b0b0 !important;
            }
        </style>
    </head>
    <body>
        <div class="row" style="margin: 10px;">
            <div class="col-md-8 col-md-offset-2">
                <div class="header clearfix">
                    <h3 class="text-muted" style="margin-top: 20px;margin-bottom: 0;">后台挂机助手</h3>
                </div>
                <hr style="margin-top: 10px;margin-bottom: 20px;">
                <div class="panel panel-info">
                    <div class="panel-heading">任务列表</div>
                    <div class="panel-body" id="joblist"></div>
                </div>
                <div class="panel panel-info">
                    <div class="panel-heading">运行日志</div>
                    <div class="panel-body">
                        <div id="result" style="overflow:auto;line-height: 30px;max-height: 400px;">
                            <div id="log"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </body>
</html>
        `;

        const bgLogs = createLogs();
        bgLogs.addLog('此页面不必保持在最前端，后台会自动进行任务', 'green');
        bgLogs.addLog('如想禁用后台刷视频功能，请关闭脚本并重启浏览器', 'blue');

        GM_addValueChangeListener('unrivalxxtbackgroundinfo', (name, oldValue, newValue, remote) => {
            if (oldValue !== newValue) {
                bgLogs.addLog(newValue);
            }
        });

        const loopShow = () => {
            const jobList = GM_getValue('unrivalBackgroundList', '1');
            if (jobList === '1') {
                _d.getElementById('joblist').innerHTML = '请将脚本升级到最新版并重启浏览器';
            } else {
                try {
                    let jobHtml = '';
                    for (let i = 0; i < jobList.length; i++) {
                        let status = '';
                        if (jobList[i].done) {
                            status = '已完成';
                        } else if (parseInt(jobList[i].playTime) > 0) {
                            status = '进行中';
                        } else {
                            status = '等待中';
                        }
                        jobHtml += `
                            <div class="panel panel-default">
                                <div class="panel-body">[${status}]${jobList[i].name}</div>
                            </div>`;
                    }
                    _d.getElementById('joblist').innerHTML = jobHtml;
                } catch (e) {
                    _d.getElementById('joblist').innerHTML = '请重启浏览器';
                }
            }
        };

        loopShow();
        setInterval(loopShow, 10000);
    }
})();