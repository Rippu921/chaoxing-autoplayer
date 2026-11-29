// ==UserScript==
// @name         学习通视音频自动挂机
// @namespace    Rippu921.autoplay
// @version      5.0
// @description  定时上报观看进度并自动翻页；识别页面完成条件（≥90%）后秒过；含后台限速防呆
// @author       Rippu921
// @copyright    2026 Rippu921；基于 hajimixiaojie 的视频播放助手 v4.3 衍生的分支
// @match        *://*.chaoxing.com/*
// @run-at       document-idle
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @license      MIT
// ==/UserScript==

(() => {
    'use strict';

    const W = unsafeWindow;
    const D = W.document;
    const L = W.location;
    const P = L.protocol;
    const H = L.host;

    const VER = '5.0';          // 只在这里改版本号，标题与日志都取它

    /* ==================== 可调参数 ==================== */
    const CFG = {
        tick: 1000,             // 计时器步长（毫秒）
        reportEvery: 30,        // 每多少秒上报一次
        pageTurn: [3000, 9000], // 翻页前随机延迟区间（毫秒）
        taskGap: [600, 2200],   // 两条之间的间隔：模拟看完一条、再点下一条的时间
        pauseEvery: [0, 0],     // 每 6–12 条之间插一次长停顿，位置随机（[0, 0] 关闭）
        pauseRange: [8000, 20000], // 长停顿时长区间（毫秒）
        shortBeacon: true,      // ≤1 秒条目补发 0/3 起始日志：真实播放器首帧就发，序列完整优先于省一条请求
        autoConfirm: true,      // 是否覆盖 window.confirm
        finishAt: 0.9,          // 进度到总时长的这个比例时，直接补一条「已看完」上报（1 = 关闭此功能）
        skipWatch: [3, 15],     // 每条视频先播这么多秒再跳（区间内随机，固定值会形成节拍）
        skipHold: 3,            // 起跳前那条正常心跳之后，再等几秒才跳
        skipTail: 10,           // 拖到的位置：距末尾 0–10 秒随机（即倒数第 10 秒到最后一秒之间）
        skipMinDuration: 30,    // 短于这个秒数的条目不做秒过（省不了时间，反而多一条异常请求）
        skipMaxRatio: 0.95,     // 只对「条件比例 ≤ 这个值」的课程秒过；显示 100% 时仍老实播完
        maxRetry: 3,            // 单次上报最多重试次数（原版解析失败是无限重试，这里给个上限）
        retryWait: 10,          // 重试前等待秒数
        hiddenWarn: 30,         // 防呆：页面在后台超过多少秒开始提示
        slowTick: 2500,         // 防呆：相邻 tick 间隔超过多少毫秒判定为「已被浏览器限速」
        sleepGap: 300000,       // 防呆：单次间隔超过多少毫秒视为系统休眠/长挂起，这段时间不计入进度
        salt: 'd_yHJ!$pdA~5',   // 上报签名盐（原脚本内联常量）
    };

    /* ==================== 工具函数 ==================== */
    const q = (name) => {
        for (const pair of L.search.replace(/^\?/, '').split('&')) {
            const i = pair.indexOf('=');
            if (i > 0 && pair.slice(0, i) === name) return decodeURIComponent(pair.slice(i + 1));
        }
        return null;
    };

    const cookie = (name) => {
        const m = ('; ' + D.cookie).match(new RegExp(';\\s*' + name + '=([^;]*)'));
        return m ? m[1] : '';
    };

    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));

    const rnd = (a, b) => Math.floor(Math.random() * (b - a)) + a;
    const pad2 = (n) => String(n).padStart(2, '0');

    const classIdFromQuery = q('clazzid') || q('clazzId') || q('classid') || q('classId');
    const courseId = q('courseid') || q('courseId');
    const UID = cookie('_uid') || cookie('UID');
    const FID = cookie('fid');

    /* ---------------- md5（本地实现，替代页面 $.md5） ---------------- */
    // --- md5 start ---
    function md5(s) {
        const hexChr = '0123456789abcdef';
        const add32 = (a, b) => (a + b) & 0xFFFFFFFF;
        const rol = (n, c) => (n << c) | (n >>> (32 - c));
        const cmn = (q, a, b, x, s, t) => add32(rol(add32(add32(a, q), add32(x, t)), s), b);
        const ff = (a, b, c, d, x, s, t) => cmn((b & c) | (~b & d), a, b, x, s, t);
        const gg = (a, b, c, d, x, s, t) => cmn((b & d) | (c & ~d), a, b, x, s, t);
        const hh = (a, b, c, d, x, s, t) => cmn(b ^ c ^ d, a, b, x, s, t);
        const ii = (a, b, c, d, x, s, t) => cmn(c ^ (b | ~d), a, b, x, s, t);

        const blk = (b, off) => {
            const out = [];
            for (let i = 0; i < 64; i += 4) {
                out[i >> 2] = b[off + i]
                    + (b[off + i + 1] << 8)
                    + (b[off + i + 2] << 16)
                    + (b[off + i + 3] << 24);
            }
            return out;
        };

        const cycle = (st, k) => {
            let a = st[0], b = st[1], c = st[2], d = st[3];
            a = ff(a, b, c, d, k[0], 7, -680876936);
            d = ff(d, a, b, c, k[1], 12, -389564586);
            c = ff(c, d, a, b, k[2], 17, 606105819);
            b = ff(b, c, d, a, k[3], 22, -1044525330);
            a = ff(a, b, c, d, k[4], 7, -176418897);
            d = ff(d, a, b, c, k[5], 12, 1200080426);
            c = ff(c, d, a, b, k[6], 17, -1473231341);
            b = ff(b, c, d, a, k[7], 22, -45705983);
            a = ff(a, b, c, d, k[8], 7, 1770035416);
            d = ff(d, a, b, c, k[9], 12, -1958414417);
            c = ff(c, d, a, b, k[10], 17, -42063);
            b = ff(b, c, d, a, k[11], 22, -1990404162);
            a = ff(a, b, c, d, k[12], 7, 1804603682);
            d = ff(d, a, b, c, k[13], 12, -40341101);
            c = ff(c, d, a, b, k[14], 17, -1502002290);
            b = ff(b, c, d, a, k[15], 22, 1236535329);

            a = gg(a, b, c, d, k[1], 5, -165796510);
            d = gg(d, a, b, c, k[6], 9, -1069501632);
            c = gg(c, d, a, b, k[11], 14, 643717713);
            b = gg(b, c, d, a, k[0], 20, -373897302);
            a = gg(a, b, c, d, k[5], 5, -701558691);
            d = gg(d, a, b, c, k[10], 9, 38016083);
            c = gg(c, d, a, b, k[15], 14, -660478335);
            b = gg(b, c, d, a, k[4], 20, -405537848);
            a = gg(a, b, c, d, k[9], 5, 568446438);
            d = gg(d, a, b, c, k[14], 9, -1019803690);
            c = gg(c, d, a, b, k[3], 14, -187363961);
            b = gg(b, c, d, a, k[8], 20, 1163531501);
            a = gg(a, b, c, d, k[13], 5, -1444681467);
            d = gg(d, a, b, c, k[2], 9, -51403784);
            c = gg(c, d, a, b, k[7], 14, 1735328473);
            b = gg(b, c, d, a, k[12], 20, -1926607734);

            a = hh(a, b, c, d, k[5], 4, -378558);
            d = hh(d, a, b, c, k[8], 11, -2022574463);
            c = hh(c, d, a, b, k[11], 16, 1839030562);
            b = hh(b, c, d, a, k[14], 23, -35309556);
            a = hh(a, b, c, d, k[1], 4, -1530992060);
            d = hh(d, a, b, c, k[4], 11, 1272893353);
            c = hh(c, d, a, b, k[7], 16, -155497632);
            b = hh(b, c, d, a, k[10], 23, -1094730640);
            a = hh(a, b, c, d, k[13], 4, 681279174);
            d = hh(d, a, b, c, k[0], 11, -358537222);
            c = hh(c, d, a, b, k[3], 16, -722521979);
            b = hh(b, c, d, a, k[6], 23, 76029189);
            a = hh(a, b, c, d, k[9], 4, -640364487);
            d = hh(d, a, b, c, k[12], 11, -421815835);
            c = hh(c, d, a, b, k[15], 16, 530742520);
            b = hh(b, c, d, a, k[2], 23, -995338651);

            a = ii(a, b, c, d, k[0], 6, -198630844);
            d = ii(d, a, b, c, k[7], 10, 1126891415);
            c = ii(c, d, a, b, k[14], 15, -1416354905);
            b = ii(b, c, d, a, k[5], 21, -57434055);
            a = ii(a, b, c, d, k[12], 6, 1700485571);
            d = ii(d, a, b, c, k[3], 10, -1894986606);
            c = ii(c, d, a, b, k[10], 15, -1051523);
            b = ii(b, c, d, a, k[1], 21, -2054922799);
            a = ii(a, b, c, d, k[8], 6, 1873313359);
            d = ii(d, a, b, c, k[15], 10, -30611744);
            c = ii(c, d, a, b, k[6], 15, -1560198380);
            b = ii(b, c, d, a, k[13], 21, 1309151649);
            a = ii(a, b, c, d, k[4], 6, -145523070);
            d = ii(d, a, b, c, k[11], 10, -1120210379);
            c = ii(c, d, a, b, k[2], 15, 718787259);
            b = ii(b, c, d, a, k[9], 21, -343485551);

            st[0] = add32(a, st[0]);
            st[1] = add32(b, st[1]);
            st[2] = add32(c, st[2]);
            st[3] = add32(d, st[3]);
        };

        const st = [1732584193, -271733879, -1732584194, 271733878];
        const bytes = new TextEncoder().encode(s);
        const len = bytes.length;
        let i = 64;
        for (; i <= len; i += 64) cycle(st, blk(bytes, i - 64));

        const tailStart = i - 64;
        const tailLen = len - tailStart;
        const buf = new Array(16).fill(0);
        let j = 0;
        for (; j < tailLen; j++) buf[j >> 2] |= bytes[tailStart + j] << ((j % 4) << 3);
        buf[j >> 2] |= 0x80 << ((j % 4) << 3);
        if (j > 55) {
            cycle(st, buf);
            buf.fill(0);
        }
        buf[14] = len * 8;
        cycle(st, buf);

        let out = '';
        for (const n of st) {
            for (let k = 0; k < 4; k++) {
                out += hexChr.charAt((n >> (k * 8 + 4)) & 0x0F) + hexChr.charAt((n >> (k * 8)) & 0x0F);
            }
        }
        return out;
    }
    // --- md5 end ---

    /* ==================== 界面 ==================== */
    const STYLE = `
        /* 整页固定为一屏：标题与任务列表占自然高度，日志区吃掉剩余空间。
           页面本身不滚动，滚动只发生在日志盒子内部，所以最新一行永远贴着底部可见。 */
        html, body { height: 100%; overflow: hidden; margin: 0 !important; padding: 0 !important;
                     background: #1a1a1a !important; color: #e0e0e0 !important;
                     font: 14px/1.6 -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }
        .vph-wrap { height: 100%; max-width: 820px; margin: 0 auto; padding: 12px 16px 14px;
                    box-sizing: border-box; display: flex; flex-direction: column; }
        .vph-title { flex: 0 0 auto; font-size: 20px; font-weight: 600; color: #f0f0f0; margin: 0 0 10px; }
        .vph-card { flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column;
                    background: #252525; border: 1px solid #383838; border-radius: 6px; margin-bottom: 10px; }
        .vph-card > h4 { flex: 0 0 auto; margin: 0; padding: 10px 14px; background: #2d2d2d;
                         border-bottom: 1px solid #383838; font-size: 14px; font-weight: 600; color: #e8e8e8; }
        .vph-card > .vph-body { flex: 1 1 auto; padding: 12px 14px; min-height: 0; }
        /* 任务列表：整张卡最高 30vh，超出时在卡片内部滚动，窗口再矮也不会截断某一行 */
        .vph-card.vph-jobs-card { max-height: 30vh; }
        .vph-card.vph-jobs-card > .vph-body { overflow-y: auto; }
        .vph-row { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #333; }
        .vph-row:last-child { border-bottom: 0; }
        .vph-name { color: #d8d8d8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-right: 12px; }
        .vph-st { flex: 0 0 auto; font-size: 12px; }
        .vph-wait { color: #8a8a8a; } .vph-run { color: #5aa9e6; }
        .vph-ok { color: #7bd88f; } .vph-bad { color: #ff6b6b; }
        /* 日志卡占满剩余高度，内部滚动；overflow-anchor 关掉，避免新行插入时视口被拽走 */
        .vph-card.vph-log-card { flex: 1 1 auto; margin-bottom: 0; }
        .vph-card.vph-log-card > .vph-body { display: flex; overflow: hidden; padding: 8px 14px 10px; }
        .vph-log { flex: 1 1 auto; min-height: 0; overflow-y: auto;
                   font-size: 12px; line-height: 1.7; overflow-anchor: none; }
        .vph-alert { flex: 0 0 auto; margin: 0 0 10px; padding: 10px 14px; border-radius: 6px;
                     font-size: 13px; line-height: 1.6;
                     background: #4a3410; border: 1px solid #8a6a1e; color: #ffd479; }
        .vph-alert-red { background: #4a1414; border-color: #9c3634; color: #ff9b9b; }
    `;

    const UI = (title) => `
        <style>${STYLE}</style>
        <div class="vph-wrap">
            <div class="vph-title">${esc(title)}</div>
            <div class="vph-alert" id="vph-alert" hidden></div>
            <div class="vph-card vph-jobs-card"><h4>任务列表</h4><div class="vph-body" id="vph-jobs"></div></div>
            <div class="vph-card vph-log-card"><h4>运行日志</h4><div class="vph-body"><div class="vph-log" id="vph-log"></div></div></div>
        </div>
    `;

    const mount = (title) => {
        D.body.innerHTML = UI(title);
        D.title = title;
    };

    const log = (() => {
        const lines = [];
        return (text, cls) => {
            lines.push(`<div class="${cls || ''}">[${pad2(new Date().getHours())}:${pad2(new Date().getMinutes())}:${pad2(new Date().getSeconds())}] ${esc(text)}</div>`);
            if (lines.length > 200) lines.shift();
            const el = D.getElementById('vph-log');
            if (el) {
                el.innerHTML = lines.join('');
                el.scrollTop = el.scrollHeight;
                // 再补一次：字体/换行在下一帧才定型，异步滚动保证最后一行不会被压到可视区外
                if (typeof requestAnimationFrame === 'function') {
                    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
                }
            }
            console.log('[vph]', text);
        };
    })();

    const jobRow = (idx, name, state) => {
        const box = D.getElementById('vph-jobs');
        if (!box) return;
        let row = D.getElementById('vph-job-' + idx);
        if (!row) {
            row = D.createElement('div');
            row.id = 'vph-job-' + idx;
            row.className = 'vph-row';
            box.appendChild(row);
        }
        const map = { wait: 'vph-wait', run: 'vph-run', ok: 'vph-ok', bad: 'vph-bad' };
        const text = { wait: '等待中', run: '进行中', ok: '已完成', bad: '异常' };
        row.innerHTML = `<span class="vph-name">${esc(name)}</span>`
            + `<span class="vph-st ${map[state] || ''}">${text[state] || ''}</span>`;
    };

    /* ==================== 读取页面上的「完成条件」 ==================== */
    // 任务点上方会显示：完成条件  观看时长 ≥ 总时长的 90%
    // 这段文字是判断「能否秒过」的唯一依据。注意 mount() 会把 body 换掉，必须先读再挂界面；
    // 条件也可能渲染在父页面（本页在 iframe 里），所以两处都找。
    const readCondition = () => {
        const texts = [];
        try {
            const topBody = W.top && W.top.document && W.top.document.body;
            if (topBody && typeof topBody.innerText === 'string') texts.push(topBody.innerText);
        } catch (e) { /* 跨域忽略 */ }
        try {
            if (D.body && typeof D.body.innerText === 'string') texts.push(D.body.innerText);
        } catch (e) { /* 忽略 */ }

        for (const txt of texts) {
            if (!txt || txt.indexOf('总时长') < 0) continue;
            const m = txt.match(/观看时长[^%]{0,24}?总时长[^%]{0,12}?(\d{1,3})\s*%/);
            if (!m) continue;
            const ratio = Number(m[1]) / 100;
            if (!(ratio > 0 && ratio <= 1)) continue;
            // 附加条件（弹题、防拖拽）会让跳转失效，出现这些字眼就不秒过
            const around = txt.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
            if (/弹题|答题|测验|防拖|不可拖|禁止拖|不允许拖/.test(around)) return null;
            return { ratio, text: m[0].replace(/\s+/g, ' ').trim() };
        }
        return null;
    };

    /* ==================== 防呆：后台/限速监测 ==================== */
    // 只读 Date.now 与 document.hidden，不发任何请求、不改上报节奏。
    // 浏览器对隐藏页的定时器分级限速：前 5 分钟仍接近 1 次/秒，超过后降到 1 次/分钟。
    // 进度本身按墙钟算，所以限速只会让上报变稀疏，不会拖慢完成时间；这里负责把这件事说清楚。
    (() => {
        let lastBeat = Date.now();
        let hiddenSince = 0;
        let slowSeen = false;
        let warned = false;

        const paint = (text, red) => {
            const el = D.getElementById('vph-alert');
            if (!el) return;
            el.hidden = false;
            el.className = 'vph-alert' + (red ? ' vph-alert-red' : '');
            el.innerHTML = esc(text);
        };

        const recover = () => {
            const sec = Math.round((Date.now() - hiddenSince) / 1000);
            const el = D.getElementById('vph-alert');
            if (el) { el.hidden = true; el.innerHTML = ''; }
            if (slowSeen) {
                log(`已回到前台：后台 ${sec} 秒（期间上报被限速拖稀，进度仍按真实时间走）`);
            } else {
                log(`已回到前台：后台 ${sec} 秒，计时恢复正常`);
            }
            hiddenSince = 0;
            slowSeen = false;
            warned = false;
            lastBeat = Date.now();
        };

        // 切回前台必须靠事件：限速期间轮询本身也是 1 次/分钟，等它发现要晚一分钟
        D.addEventListener('visibilitychange', () => {
            if (D.hidden) {
                if (!hiddenSince) hiddenSince = Date.now();
            } else if (hiddenSince) {
                recover();
            }
        });

        setInterval(() => {
            const now = Date.now();
            const gap = now - lastBeat;
            lastBeat = now;

            // 系统休眠/长挂起：这段时间没有心跳，不能当成「后台限速」，复位即可
            // （进度那边由 play 自己按 sleepGap 暂停计时，不在这里处理）
            if (gap > CFG.sleepGap) {
                slowSeen = false;
                warned = false;
                hiddenSince = D.hidden ? now : 0;
                if (!D.hidden) {
                    const el = D.getElementById('vph-alert');
                    if (el) { el.hidden = true; el.innerHTML = ''; }
                }
                return;
            }

            if (D.hidden) {
                if (!hiddenSince) hiddenSince = now;
                if (gap > CFG.slowTick) slowSeen = true;
                const sec = Math.round((now - hiddenSince) / 1000);

                if (slowSeen) {
                    // 进度按墙钟走，所以变慢的是「上报密度」，不是进度本身
                    paint(`本页在后台，浏览器已把计时降到约 ${Math.max(1, Math.round(gap / 1000))} 秒一次：`
                        + `两次上报之间会隔这么久，进度仍按真实时间推进，完成时间不受影响。后台已 ${sec} 秒。`, true);
                    if (!warned) {
                        warned = true;
                        log(`本页在后台，上报间隔已被拉长到 ${Math.max(1, Math.round(gap / 1000))} 秒（进度不受影响）`, 'vph-bad');
                    }
                } else if (sec >= CFG.hiddenWarn) {
                    paint(`本页已在后台 ${sec} 秒。后台满 5 分钟后浏览器会把计时降到 1 次/分钟，`
                        + `上报会变稀疏，但进度仍按真实时间走，不必切回来。`, false);
                    if (!warned) {
                        warned = true;
                        log(`本页在后台已 ${sec} 秒：再过几分钟上报会变稀疏（进度不受影响）`);
                    }
                }
                return;
            }

            // 兜底：事件没触发（如浏览器直接最小化到托盘）时，靠轮询发现已回前台
            if (hiddenSince) recover();
        }, 1000);
    })();

    if (CFG.autoConfirm) {
        W.confirm = () => true;
        setInterval(() => { W.confirm = () => true; }, 2000);
    }

    /* ==================== 分支一：小节视频页 ==================== */
    if (L.href.indexOf('knowledge/cards') > 0) {
        // 未开放章节：尝试 ut=t，闯关模式则提示后退出
        const spans = D.getElementsByTagName('span');
        for (let i = 0; i < spans.length; i++) {
            if (spans[i].innerHTML.indexOf('章节未开放') === -1) continue;
            if (L.href.indexOf('ut=s') !== -1) {
                L.href = L.href.replace('ut=s', 'ut=t').replace(/&cpi=[0-9]{1,10}/, '');
            } else if (L.href.indexOf('ut=t') !== -1) {
                spans[i].innerHTML = '此课程为闯关模式，请回到上一章节完成学习任务';
                return;
            }
            break;
        }

        const getStr = (str, start, end) => str.substring(str.indexOf(start), str.indexOf(end)).replace(start, '');

        let param = null;
        const scripts = D.getElementsByTagName('script');
        for (let i = 0; i < scripts.length; i++) {
            const html = scripts[i].innerHTML;
            if (html.indexOf('mArg = "";') === -1) continue;
            if (html.indexOf('==UserScript==') !== -1) continue;
            param = getStr(html, 'try{\n    mArg = ', ';\n}catch(e){');
        }
        if (param === null) return;

        // 视频代理页地址（仅用于 Referer）
        let vrefer;
        try {
            vrefer = D.getElementsByClassName('ans-attach-online ans-insertvideo-online')[0].src;
        } catch (e) {
            vrefer = P + '//' + H + '/ananas/modules/video/index.html?v=2022-1118-1729';
        }

        let pageData = null;
        try { pageData = JSON.parse(param); } catch (e) { pageData = null; }

        try { W.top.hajimixiaojiePageRd = String(Math.random()); } catch (e) { /* 跨域忽略 */ }

        // 必须在 mount 之前读：界面会覆盖 body，条件文字随之消失
        const pageCond = readCondition();

        mount('视频播放助手 v' + VER);
        // 版本写进日志：以后只看日志就能确认跑的是哪一版，不用去翻脚本头
        log('v' + VER + ' · 直接最小化浏览器即可挂机，计时只会慢一点');
        log(pageCond
            ? `检测到页面完成条件：${pageCond.text} → ${pageCond.ratio <= CFG.skipMaxRatio
                ? `长视频只播 ${CFG.skipWatch[0]}–${CFG.skipWatch[1]} 秒即收尾`
                : '比例偏高（> ' + Math.round(CFG.skipMaxRatio * 100) + '%），本条仍完整播放'}`
            : '页面未显示完成条件 → 按完整播放（到 90% 再补满）');

        const turn = (reason) => {
            const d = rnd(CFG.pageTurn[0], CFG.pageTurn[1]);
            log((reason || '全部任务处理完毕') + `，${d} ms 后翻页`, 'vph-ok');
            setTimeout(() => { try { W.top.jump = true; } catch (e) { log('翻页失败：' + e.message, 'vph-bad'); } }, d);
        };

        if (!pageData || !pageData.attachments) { turn('此页无视频任务'); return; }

        const data = pageData.defaults || {};
        const classId = data.clazzId || classIdFromQuery;
        const reportUrl = data.reportUrl;
        const uid = UID || data.userid;
        const fid = FID || data.fid;

        const jobs = pageData.attachments.filter(
            (a) => a.type === 'video' && a.job === true && a.isPassed !== true
        );
        if (!jobs.length) { turn('此页无待完成视频'); return; }
        jobs.forEach((j, i) => jobRow(i, j.property.name, 'wait'));

        const tasks = [];
        let active = null;
        let finished = 0;
        let nextPauseAt = 0;
        let stopped = false;
        let finishRatio = CFG.finishAt;   // 会话级：一旦服务端不认提前收尾，本页后续条目改回完整播放
        // 页面明示的完成比例；比例过高（如 100%）时不做秒过，被拒后同样置 0
        let skipRatio = (pageCond && pageCond.ratio <= CFG.skipMaxRatio) ? pageCond.ratio : 0;

        const encText = (t, playTime) => `[${t.classId}][${t.uid}][${t.jobid}][${t.objectId}]`
            + `[${playTime * 1000}][${CFG.salt}][${t.duration * 1000}][0_${t.duration}]`;

        const report = (t, playTime, isdrag) => new Promise((resolve, reject) => {
            const enc = md5(encText(t, playTime));
            const dtype = t.module && t.module.indexOf('audio') >= 0 ? 'Audio' : 'Video';
            const url = t.reportUrl + '/' + t.dtoken
                + '?clazzId=' + t.classId
                + '&playingTime=' + playTime
                + '&duration=' + t.duration
                + '&clipTime=0_' + t.duration
                + '&objectId=' + t.objectId
                + '&otherInfo=' + t.otherInfo
                + '&jobid=' + t.jobid
                + '&userid=' + t.uid
                + '&isdrag=' + isdrag
                + '&view=pc&enc=' + enc
                + '&rt=' + t.rt
                + '&dtype=' + dtype
                + '&_t=' + Date.now();

            GM_xmlhttpRequest({
                method: 'get',
                url,
                timeout: 15000,
                headers: {
                    Host: H,
                    Referer: t.referer,
                    'Sec-Fetch-Site': 'same-origin',
                    'Content-Type': 'application/json',
                },
                onload(res) {
                    const text = res.responseText || '';
                    let json;
                    try {
                        json = JSON.parse(text);
                    } catch (e) {
                        // 与原版一致：只有「解析失败」时才把验证码当风控信号
                        if (text.indexOf('验证码') >= 0) {
                            reject(Object.assign(new Error('触发验证码'), { risk: true }));
                        } else {
                            reject(new Error('返回非 JSON'));
                        }
                        return;
                    }
                    resolve(json);
                },
                onerror: () => reject(new Error('网络错误')),
                ontimeout: () => reject(new Error('请求超时')),
            });
        });

        const fetchTask = (item) => new Promise((resolve) => {
            const url = P + '//' + H + '/ananas/status/' + item.property.objectid
                + '?k=' + fid + '&flag=normal&_dc=' + Date.now();
            GM_xmlhttpRequest({
                method: 'get',
                url,
                timeout: 15000,
                headers: { Host: H, Referer: vrefer, 'Sec-Fetch-Site': 'same-origin' },
                onload(res) {
                    let info;
                    try { info = JSON.parse(res.responseText); } catch (e) { resolve(null); return; }
                    if (info.duration === undefined) { resolve(null); return; }
                    resolve({
                        jobid: item.jobid,
                        objectId: item.property.objectid,
                        name: item.property.name,
                        module: item.property.module,
                        duration: Number(info.duration),
                        dtoken: info.dtoken,
                        rt: item.property.rt || '0.9',
                        otherInfo: item.otherInfo,
                        classId,
                        uid,
                        reportUrl,
                        referer: vrefer,
                    });
                },
                onerror: () => resolve(null),
                ontimeout: () => resolve(null),
            });
        });

        const play = (t, idx) => new Promise((resolve) => {
            D.cookie = 'videojs_id=' + String(parseInt(Math.random() * 9999999, 10)) + ';path=/';
            log('开始：' + t.name);
            jobRow(idx, t.name, 'run');

            let startedAt = Date.now();
            let lastFire = startedAt;
            let lastReportAt = startedAt;
            let elapsed = 0;
            // 秒过参数：每条各自随机，避免所有视频都「看 5 秒、拖到 100%」形成固定节拍
            const watchSec = rnd(CFG.skipWatch[0], CFG.skipWatch[1] + 1);
            // 拖到的位置落在「倒数第 10 秒 ~ 最后一秒」之间；真人拖进度条很少正好拖到底
            const skipTo = skipRatio > 0 && t.duration >= CFG.skipMinDuration
                ? Math.max(1, t.duration - rnd(0, CFG.skipTail + 1))
                : 0;
            let reported = -1;          // 已上报到的 playingTime，-1 表示还没报过
            let retry = 0;
            let cooldownUntil = 0;      // 毫秒时间戳
            let pendingReport = false;
            let busy = false;
            let done = false;

            const finish = (ok, msg, fatal) => {
                if (done) return;
                done = true;
                clearInterval(timer);
                jobRow(idx, t.name, ok ? 'ok' : 'bad');
                log(msg || (t.name + (ok ? ' 已完成' : ' 未完成')), ok ? 'vph-ok' : 'vph-bad');
                // 只有风控才整站停；普通失败与原版一致：放弃这条，继续下一个
                if (!ok && fatal) stopped = true;
                resolve();
            };

            // 秒级短条目（音频居多）：真实播放器会先发一条 playingTime=0 / isdrag=3 的起始日志。
            // 若等第一个 tick 才发，那一刻 elapsed 已到终点，起始日志会被 isEnd 规则覆盖掉，
            // 服务端只看到一条孤立的「完成」，序列不完整。这里在计时器启动前先补发。
            if (CFG.shortBeacon && t.duration <= 1) {
                report(t, 0, '3').catch(() => {});
            }

            const timer = setInterval(async () => {
                if (done) return;
                const now = Date.now();
                const gap = now - lastFire;
                lastFire = now;

                // 系统休眠/长挂起：这段时间没人在看，按「暂停」处理，不把秒数算进进度
                if (gap > CFG.sleepGap) {
                    startedAt += gap;
                    log(`检测到长时间挂起（${Math.round(gap / 1000)} 秒），本条暂停计时，进度不跳变`, 'vph-bad');
                }

                // 进度按墙钟算，不按 tick 数算：后台节流会把 tick 间隔拉到 1.5–2 秒，
                // 按 tick 累加就会变成 0.6 倍速（上报间隔 50 秒却只 +30 秒进度），那才像挂机。
                elapsed = Math.min(Math.floor((now - startedAt) / 1000), t.duration);

                const isEnd = elapsed >= t.duration;
                const first = reported < 0;

                // ① 秒过：页面明示了完成条件（如「观看时长 ≥ 总时长的 90%」）时，
                //    先留一条正常心跳（真的看了几秒），再跳到阈值处收尾 —— 等价于「点开、
                //    看两眼、把进度条拖到最后」，这是真人偷懒时最常见的动作序列。
                const skipProbe = skipTo > 0 && !isEnd && elapsed >= watchSec
                    && reported < watchSec;
                const skipJump = skipTo > 0 && !isEnd && elapsed >= watchSec + CFG.skipHold;

                // ② 页面没有提示时：到达 finishAt 后把最后一段补满（保守版）
                const thJump = skipTo <= 0 && finishRatio < 1 && t.duration > 1 && !isEnd
                    && elapsed >= t.duration * finishRatio;

                const jumping = skipJump || thJump;

                // 到期就挂起标记，绝不错过（即使此刻正有请求在飞）
                if (first || isEnd || skipProbe || jumping
                    || elapsed - Math.max(reported, 0) >= CFG.reportEvery) pendingReport = true;
                if (busy || now < cooldownUntil || !pendingReport) return;

                const playTime = jumping
                    ? (skipJump ? skipTo : t.duration)
                    : (isEnd ? t.duration : (first ? 0 : elapsed));
                const isdrag = (jumping || isEnd) ? '4' : (first ? '3' : '0');

                busy = true;
                const prevReported = reported;
                try {
                    const res = await report(t, playTime, isdrag);
                    pendingReport = false;
                    retry = 0;
                    reported = playTime;

                    if (jumping) {
                        if (res && res.isPassed) {
                            log(skipJump
                                ? `${t.name} 只看了 ${elapsed} 秒，按页面条件（${Math.round(skipRatio * 100)}%）拖到 ${skipTo}/${t.duration} 秒收尾`
                                : `${t.name} 在 ${Math.round(finishRatio * 100)}%（${elapsed}/${t.duration} 秒）处补满收尾`, 'vph-ok');
                            finish(true, t.name + ' 已通过');
                            return;
                        }
                        // 服务端不认这个跳转（可能有弹题、防拖拽，或要求真实时长）：
                        // 已经报过终点了，再报更小的 playingTime 就是进度回退，只能收手并交回人工。
                        skipRatio = 0;
                        finishRatio = 1;
                        log('服务端未认可跳转完成，本页后续改为完整播放', 'vph-bad');
                        finish(false, `${t.name} 已上报完成但服务端未认可（可能有弹题/防拖拽），请手动检查该条`);
                        return;
                    }

                    if (res && res.isPassed) { finish(true, t.name + ' 已通过'); return; }
                    if (isEnd) { finish(true, t.name + ' 播放完毕'); return; }
                    // 「距上次」写进日志，是为了让每次上报自带诊断：
                    // 进度 +30 而这里显示 +37 秒，说明跑的不是墙钟版本；两者相等才正常。
                    const beat = prevReported >= 0
                        ? `（距上次 ${Math.round((now - lastReportAt) / 1000)} 秒）`
                        : '';
                    log(`${t.name} 上报 ${playTime}/${t.duration} 秒${beat}，剩余约 ${t.duration - playTime} 秒`);
                    lastReportAt = now;
                } catch (e) {
                    if (e && e.risk) { finish(false, '已被风控，请手动处理', true); return; }
                    retry += 1;
                    if (retry > CFG.maxRetry) { finish(false, `上报失败 ${retry} 次：${e.message}`); return; }
                    cooldownUntil = now + CFG.retryWait * 1000;
                    log(`上报失败（${e.message}），${CFG.retryWait} 秒后补报`, 'vph-bad');
                } finally {
                    busy = false;
                }
            }, CFG.tick);
        });

        const pump = async () => {
            if (stopped || active) return;
            const idx = tasks.findIndex((t) => !t.done && !t.running);
            if (idx < 0) {
                if (tasks.length && tasks.every((t) => t.done || t.running)) {
                    if (!tasks.some((t) => t.running)) turn();
                }
                return;
            }
            const t = tasks[idx];
            t.running = true;
            active = t;
            // status 查询推迟到这里：真人打开第 N 条时才请求第 N 条的 status，
            // 开页就把整页条目全取一遍，是脚本才有的形态。
            const detail = await fetchTask(t.job);
            if (!detail) {
                t.running = false;
                t.done = true;
                active = null;
                jobRow(t.index, t.name, 'bad');
                log('取不到条目信息：' + t.name, 'vph-bad');
                setTimeout(pump, rnd(CFG.taskGap[0], CFG.taskGap[1]));
                return;
            }
            Object.assign(t, detail);
            await play(t, t.index);
            t.running = false;
            t.done = true;
            active = null;
            finished += 1;
            // 连续处理几十条时的节奏：条间短间隔 + 随机位置的长停顿。
            // 位置固定（如每 10 条整）本身也是一种节拍，所以每次重新抽。
            let wait = rnd(CFG.taskGap[0], CFG.taskGap[1]);
            if (CFG.pauseEvery[1] > 0) {
                if (!nextPauseAt) nextPauseAt = rnd(CFG.pauseEvery[0], CFG.pauseEvery[1]);
                if (finished >= nextPauseAt) {
                    wait = rnd(CFG.pauseRange[0], CFG.pauseRange[1]);
                    nextPauseAt = finished + rnd(CFG.pauseEvery[0], CFG.pauseEvery[1]);
                }
            }
            setTimeout(pump, wait);
        };

        // 任务表先只放元数据，status 与 dtoken 等轮到它时再取（见 pump）
        jobs.forEach((j, i) => tasks.push({
            job: j,
            index: i,
            jobid: j.jobid,
            objectId: j.property.objectid,
            name: j.property.name,
            module: j.property.module,
            rt: j.property.rt || '0.9',
            otherInfo: j.otherInfo,
            duration: null,
            dtoken: null,
            classId,
            uid,
            reportUrl,
            referer: vrefer,
            done: false,
            running: false,
        }));
        pump();
        return;
    }

    /* ==================== 分支二：学习页（负责翻页） ==================== */
    if (L.href.indexOf('mycourse/studentstudy') !== -1) {
        W.jump = false;

        // 切标签时改标题提示
        D.addEventListener('visibilitychange', () => {
            if (D.hidden) {
                let flip = 0;
                const timer = setInterval(() => {
                    if (!D.hidden) { clearInterval(timer); D.title = '学生学习页面'; return; }
                    flip ^= 1;
                    D.title = flip ? '🙈挂机中' : '🙉挂机中';
                }, 1300);
            } else {
                D.title = '学生学习页面';
            }
        });

        // 拦截目录切换：本章节由脚本自行翻页
        const rawGetTeacherAjax = W.getTeacherAjax;
        W.getTeacherAjax = (courseid, classid, cid) => {
            if (cid == q('chapterId')) return;
            W.top.hajimixiaojiePageRd = '';
            if (typeof rawGetTeacherAjax === 'function') rawGetTeacherAjax(courseid, classid, cid);
        };

        // 让目录项可点击
        setInterval(() => {
            const bind = (el) => {
                const id = el.getAttribute('id') || '';
                if (id.indexOf('cur') === -1) return;
                el.setAttribute(
                    'onclick',
                    `getTeacherAjax('${courseId}','${classIdFromQuery}','${id.replace('cur', '')}');`
                );
            };
            if (q('mooc2') === '1') {
                [].forEach.call(D.getElementsByClassName('posCatalog_select'), bind);
            } else {
                [].forEach.call(D.getElementsByTagName('h4'), bind);
                [].forEach.call(D.getElementsByTagName('h5'), bind);
            }
        }, 1000);

        // 监听子页发出的翻页信号
        setInterval(() => {
            if (!W.jump) return;
            W.jump = false;
            const token = W.top.hajimixiaojiePageRd;
            const delay = rnd(CFG.pageTurn[0], CFG.pageTurn[1]);
            setTimeout(() => {
                if (token !== W.top.hajimixiaojiePageRd) return;
                const btn = q('mooc2') === '1'
                    ? D.getElementsByClassName('jb_btn jb_btn_92 fs14 prev_next next')
                    : D.getElementsByClassName('orientationright');
                if (!btn || !btn.length) { console.warn('[vph] 未找到下一页按钮'); return; }
                btn[0].click();
            }, delay);
        }, 500);
    }
})();
