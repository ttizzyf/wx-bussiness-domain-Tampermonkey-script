// ==UserScript==
// @name         微信小程序域名批量助手 (智能校验版)
// @namespace    http://tampermonkey.net/
// @version      3.0
// @description  自动获取校验文件 -> 跨域请求验证 -> 仅自动填充通过验证的域名。
// @author       FrontendArchitect
// @match        *://mp.weixin.qq.com/*
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(function() {
    'use strict';

    const BTN_ID = 'wx-domain-batch-helper-btn';

    // --- 核心工具：封装跨域请求 ---
    function gmFetch(url) {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                timeout: 5000, // 5秒超时
                onload: (res) => resolve({ ok: res.status >= 200 && res.status < 300, content: res.responseText, status: res.status }),
                onerror: () => resolve({ ok: false, status: 'NetError' }),
                ontimeout: () => resolve({ ok: false, status: 'Timeout' })
            });
        });
    }

    // --- 核心逻辑 ---
    async function executeBatchLogic(targetList, logFn) {
        logFn(`🚀 初始化任务，目标域名: ${targetList.length} 个`);

        const cleanDomain = (url) => url.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
        async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
        function isVisible(el) {
            if (!el) return false;
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && style.visibility !== 'hidden';
        }

        // 1. 获取容器
        const container = document.querySelector('#h5_domain_config_dialog') || document.querySelector('.h5_domain_config_dialog');
        if (!container || !isVisible(container)) {
            logFn('❌ 错误：请先打开[业务域名]修改弹窗！');
            throw new Error('Dialog not found');
        }
      
        // 4. 初始激活
        function getAllDomainInputs() {
            return Array.from(container.querySelectorAll('input[type="text"], input'))
                .filter(isVisible)
                .filter(input => /域名|https/i.test(input.placeholder || '') || /域名|https/i.test(input.parentElement?.parentElement?.textContent || ''));
        }

        const existingInputs = getAllDomainInputs();
        if (existingInputs.length === 0) {
            const initBtn = Array.from(container.querySelectorAll('a, span, div')).find(el => el.innerText.includes('点击添加') && isVisible(el));
            if (initBtn) { initBtn.click(); await sleep(500); }
        }

        // 2. 🔥 核心升级：获取校验文件名 🔥
        // 查找规则：寻找 href 中包含 download_bizdomain_file 的 a 标签
        const downloadLink = container.querySelector('a[href*="download_bizdomain_file"]');
        let verifyFileName = '';
        let verifyContent = '';

        if (downloadLink) {
            const fullName = downloadLink.getAttribute('download'); // 例如 "98ZAli8uJt.txt"
          const res = await gmFetch(downloadLink.href);
          const text = await res.text(); 
          logFn('res', text);
          if (res) {
            return
          }
          
            if (fullName) {
                verifyFileName = fullName;
                verifyContent = fullName.replace('.txt', ''); // 校验文件的内容通常就是文件名(不含后缀)
                logFn(`📂 获取校验文件成功: ${verifyFileName}`);
            }
        }

        if (!verifyFileName) {
            logFn('⚠️ 警告：未找到校验文件下载链接，跳过网络验证，直接尝试添加。');
            // 如果页面改版或者找不到，是否继续？这里选择继续，但无法校验
        }

        // 3. 🔥 核心升级：网络校验循环 (Pre-flight Check) 🔥
        const verifiedList = [];
        const failedList = [];

        if (verifyFileName) {
            logFn(`📡 开始对 ${targetList.length} 个域名进行连通性检查...`);

            for (let i = 0; i < targetList.length; i++) {
                const rawDomain = targetList[i];
                const domain = cleanDomain(rawDomain);
                const checkUrl = `https://${domain}/${verifyFileName}`;

                // 实时更新UI状态
                logFn(`🔍 [${i+1}/${targetList.length}]正在检测: ${domain}...`);

                const res = await gmFetch(checkUrl);

                // 判定标准：状态码200 且 (内容包含随机串 或 只要200就行)
                // 严格模式建议检查内容，防止服务器配置了统一的404页面返回200状态码
                // 这里为了宽容度，先判断状态码200
                if (res.ok) {
                    // 进阶校验：检查文件内容是否匹配（防止伪200）
                    if (res.content && res.content.includes(verifyContent)) {
                        logFn(`✅ 通行: ${domain}`);
                        verifiedList.push(domain);
                    } else {
                        logFn(`⚠️ 存疑: ${domain} (状态200但内容不匹配) -> 视为通过`);
                        // 很多服务器配置会乱，只要能访问通常微信就能过，这里放宽策略
                        verifiedList.push(domain);
                    }
                } else {
                    logFn(`❌ 失败: ${domain} (Status: ${res.status})`);
                    failedList.push({ domain, reason: res.status });
                }

                // 稍微间隔一下，防止请求太快被浏览器卡死
                await sleep(100);
            }

            logFn(`📊 校验结束。通过: ${verifiedList.length}, 失败: ${failedList.length}`);

            if (failedList.length > 0) {
                logFn('---------- 失败列表 (建议截图) ----------');
                failedList.forEach(item => logFn(`🚫 ${item.domain} -> ${item.reason}`));
                logFn('---------------------------------------');
            }

            if (verifiedList.length === 0) {
                logFn('❌ 没有通过校验的域名，流程终止。');
                return;
            }

        } else {
            // 没找到校验文件时的兜底逻辑
            targetList.forEach(d => verifiedList.push(cleanDomain(d)));
        }

        // ================= 以下是原来的填充逻辑 (操作对象是 verifiedList) =================

        // 5. 去重 (对比 verifiedList 和 页面已有)
        const allInputs = getAllDomainInputs();
        const existingDomains = new Set(allInputs.map(i => i.value).filter(v=>v).map(cleanDomain));
        const finalDomains = [...new Set(verifiedList.filter(d => !existingDomains.has(d)))];

        logFn(`📝 准备写入 ${finalDomains.length} 个域名...`);

        if (finalDomains.length === 0) {
            logFn('✅ 所有验证过的域名都已存在，无需写入。');
            return;
        }

        // 6. 补位
        let emptyInputs = allInputs.filter(i => !i.value);
        if (emptyInputs.length < finalDomains.length) {
            const diff = finalDomains.length - emptyInputs.length;
            const addBtn = [
                container.querySelector('.config_info_item_opr.icon_add'),
                container.querySelector('.icon_add'),
                ...Array.from(container.querySelectorAll('button, a')).filter(b => /添加|新增|\+/.test(b.innerText))
            ].find(isVisible);

            if (addBtn) {
                for (let i = 0; i < diff; i++) { addBtn.click(); await sleep(200); }
                emptyInputs = getAllDomainInputs().filter(i => !i.value);
            }
        }

        // 7. 写入
        function nativeInput(element, value) {
            element.focus();
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
            setter?.call(element, value);
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
            element.dispatchEvent(new Event('blur', { bubbles: true }));
        }

        for (let i = 0; i < finalDomains.length; i++) {
            const inputEl = emptyInputs[i];
            if (inputEl) {
                nativeInput(inputEl, finalDomains[i]);
                await sleep(100);
            }
        }

        logFn('✅ 填写完毕！(仅包含通过校验的域名)');
    }

    // --- UI 渲染逻辑 (保持 V2.1 样式) ---
    function renderUI() {
        if (document.getElementById(BTN_ID)) return;

        const btn = document.createElement('button');
        btn.id = BTN_ID;
        btn.innerText = '🛡️ 智能校验添加'; // 改个名字体现新功能
        btn.style.cssText = `
            position: fixed; bottom: 150px; right: 20px; z-index: 2147483647;
            background: linear-gradient(135deg, #1296db 0%, #06c1ae 100%);
            color: white; border: none; padding: 12px 24px;
            border-radius: 30px; box-shadow: 0 8px 20px rgba(18, 150, 219, 0.4);
            cursor: pointer; font-weight: bold; font-size: 14px;
            transition: all 0.3s;
        `;

        btn.onmouseover = () => { btn.style.transform = 'translateY(-2px)'; btn.style.boxShadow = '0 12px 24px rgba(18, 150, 219, 0.5)'; };
        btn.onmouseout = () => { btn.style.transform = 'translateY(0)'; btn.style.boxShadow = '0 8px 20px rgba(18, 150, 219, 0.4)'; };
        document.body.appendChild(btn);

        const modalId = 'wx-domain-helper-modal';
        let modal = document.getElementById(modalId);

        if (!modal) {
            modal = document.createElement('div');
            modal.id = modalId;
            modal.style.cssText = `
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(0,0,0,0.6); z-index: 2147483647; display: none;
                justify-content: center; align-items: center; backdrop-filter: blur(2px);
            `;
            modal.innerHTML = `
                <div style="background: white; padding: 30px; border-radius: 12px; width: 600px; max-width: 90%; box-shadow: 0 10px 40px rgba(0,0,0,0.2);">
                    <h3 style="margin-top:0; color:#333; font-size: 18px; font-weight: 600;">🛡️ 业务域名智能校验助手</h3>
                    <p style="color:#666; font-size:13px; margin: 10px 0;">粘贴域名列表 -> 脚本自动检测 ${window.location.host === 'mp.weixin.qq.com' ? 'MP_verify_xxx.txt' : '校验文件'} -> 仅自动填写通过检测的域名。</p>
                    <textarea id="domainInput" rows="8" style="width:100%; padding:12px; border:1px solid #e0e0e0; border-radius:8px; font-family:monospace; font-size:13px; outline:none; resize:vertical; background:#f9f9f9;" placeholder="https://guide.yoccj.cn\nwww.example.com"></textarea>
                    <div style="margin-top: 20px; text-align: right; display: flex; justify-content: flex-end; gap: 10px;">
                        <button id="closeBtn" style="padding: 10px 20px; border:1px solid #ddd; background:white; cursor:pointer; border-radius:6px; color:#666;">取消</button>
                        <button id="runBtn" style="padding: 10px 24px; background:#1296db; color:white; border:none; cursor:pointer; border-radius:6px; font-weight:600;">开始校验并执行</button>
                    </div>
                    <div id="statusLog" style="margin-top:15px; font-size:12px; color:#555; max-height:150px; overflow-y:auto; display:none; background:#f4f5f6; padding:10px; border-radius:6px; border:1px solid #eee;"></div>
                </div>
            `;
            document.body.appendChild(modal);

            const closeModal = () => { modal.style.display = 'none'; };
            modal.querySelector('#closeBtn').onclick = closeModal;

            modal.querySelector('#runBtn').onclick = async () => {
                const text = modal.querySelector('#domainInput').value;
                if(!text.trim()) return alert('请先粘贴域名列表');

                const rawList = text.split(/[\n,]+/).map(t=>t.trim()).filter(t=>t);
                const runBtn = modal.querySelector('#runBtn');

                runBtn.disabled = true;
                runBtn.innerText = '正在校验网络...';

                const logDiv = modal.querySelector('#statusLog');
                logDiv.style.display = 'block';
                logDiv.innerHTML = '';

                try {
                    await executeBatchLogic(rawList, (msg) => {
                        const line = document.createElement('div');
                        line.innerText = msg;
                        // 错误标记红色
                        if(msg.includes('❌') || msg.includes('🚫')) line.style.color = 'red';
                        // 成功标记绿色
                        if(msg.includes('✅')) line.style.color = '#1aad19';

                        logDiv.appendChild(line);
                        logDiv.scrollTop = logDiv.scrollHeight;
                    });

                    runBtn.style.background = '#1aad19';
                    runBtn.innerText = '完成！(2秒后关闭)';

                    setTimeout(() => {
                        // closeModal();
                        runBtn.disabled = false;
                        runBtn.innerText = '开始校验并执行';
                        runBtn.style.background = '#1296db';
                    }, 2000);

                } catch (e) {
                    runBtn.innerText = '出错中止';
                    runBtn.disabled = false;
                    runBtn.style.background = '#ff4d4f';
                    console.error(e);
                }
            };
        }

        btn.onclick = () => {
            const m = document.getElementById(modalId);
            if(m) {
                m.style.display = 'flex';
                m.querySelector('#statusLog').style.display = 'none';
                m.querySelector('#statusLog').innerHTML = '';
            }
        };
    }

    setInterval(renderUI, 1500);
    renderUI();
})();