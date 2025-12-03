// ==UserScript==
// @name         微信小程序域名批量助手 (正式版)
// @namespace    http://tampermonkey.net/
// @version      5.0
// @description  自动获取校验文件 -> 跨域请求验证 -> 仅自动填充通过验证的域名。
// @author       fe-wj
// @match        *://mp.weixin.qq.com/*
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(function() {
    'use strict';

    const BTN_ID = 'wx-domain-helper-prod-btn';

    // --- 1. 核心工具：封装跨域请求 ---
    const gmFetch = (url) => {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url: url,
                timeout: 5000,
                onload: (res) => resolve({ ok: res.status >= 200 && res.status < 300, content: res.responseText, status: res.status }),
                onerror: () => resolve({ ok: false, status: 'NetError' }),
                ontimeout: () => resolve({ ok: false, status: 'Timeout' })
            });
        });
    };

    // --- 2. 核心业务逻辑 (原 logic.js 内容) ---
    async function executeBatchLogic(targetList, logFn) {
        logFn(`🚀 初始化任务，目标域名: ${targetList.length} 个`);

        // 工具函数
        const cleanDomain = (url) => url.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
        const sleep = (ms) => new Promise(r => setTimeout(r, ms));
        const isVisible = (el) => {
            if (!el) return false;
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
        };

        // 模拟原生输入
        function nativeInput(element, value) {
            element.focus();
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
            setter?.call(element, value);
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
            element.dispatchEvent(new Event('blur', { bubbles: true }));
        }

        // A. 获取操作容器
        const container = document.querySelector('#h5_domain_config_dialog') || document.querySelector('.h5_domain_config_dialog');
        if (!container || !isVisible(container)) {
            logFn('❌ 错误：请先打开[业务域名]修改弹窗！');
            throw new Error('Dialog not found');
        }

        // B. 初始状态处理（如果列表为空，点击初始添加按钮）
        function getAllDomainInputs() {
            return Array.from(container.querySelectorAll('input[type="text"], input'))
                .filter(isVisible)
                .filter(input => /域名|https/i.test(input.placeholder || '') || /域名|https/i.test(input.parentElement?.parentElement?.textContent || ''));
        }

        const existingInputs = getAllDomainInputs();
        if (existingInputs.length === 0) {
            // 尝试查找初始添加按钮
            const emptyStateDiv = document.querySelector('.empty_business_domain');
            const initBtn = emptyStateDiv ? emptyStateDiv.querySelector('a') : null;

            if (initBtn && isVisible(initBtn)) {
                logFn('🧐 检测到初始状态，点击激活...');
                initBtn.click();
                await sleep(500);
            } else {
                // 备用查找方案
                const altBtn = Array.from(container.querySelectorAll('a, span, div')).find(el => el.innerText.includes('点击添加') && isVisible(el));
                if (altBtn) {
                    altBtn.click();
                    await sleep(500);
                }
            }
        }

        // C. 获取并读取校验文件
        const downloadLink = container.querySelector('a[href*="download_bizdomain_file"]');
        let verifyFileName = '';
        let verifyContent = '';

        if (downloadLink) {
            const fullName = downloadLink.getAttribute('download'); // 例如 "98ZAli8uJt.txt"
            if (fullName) {
                verifyFileName = fullName;
                // 默认用文件名作为校验内容
                verifyContent = fullName.replace('.txt', '');
                logFn(`📂 识别到文件名: ${verifyFileName}`);

                // 尝试下载文件以获取真实内容（防止内容与文件名不一致）
                try {
                    logFn('⬇️ 正在读取校验文件真实内容...');
                    const res = await gmFetch(downloadLink.href);
                    if (res.ok && res.content) {
                        verifyContent = res.content.trim();
                        logFn(`📄 校验内容已获取: "${verifyContent}"`);
                    }
                } catch (error) {
                    logFn(`⚠️ 无法读取校验文件内容，将使用文件名验证: ${error.message}`);
                }
            }
        } else {
            logFn('⚠️ 未找到校验文件下载链接，无法进行网络验证。');
        }

        if (!verifyFileName) {
            logFn('🛑 无法获取校验信息，跳过验证，流程终止以防报错。');
            return;
        }

        // D. 网络连通性校验
        const verifiedList = [];
        const failedList = [];

        logFn(`📡 开始对 ${targetList.length} 个域名进行连通性检查...`);

        for (let i = 0; i < targetList.length; i++) {
            const rawDomain = targetList[i];
            const domain = cleanDomain(rawDomain);
            const checkUrl = `https://${domain}/${verifyFileName}`;

            logFn(`🔍 [${i+1}/${targetList.length}] 检测: ${domain}...`);

            const res = await gmFetch(checkUrl);

            if (res.ok) {
                // 严格校验内容
                if (res.content && res.content.includes(verifyContent)) {
                    logFn(`✅ 验证通过: ${domain}`);
                    verifiedList.push(domain);
                } else {
                    logFn(`❌ 验证失败: ${domain} (HTTP 200 但内容不匹配)`);
                    failedList.push({ domain, reason: '内容不匹配' });
                }
            } else {
                logFn(`❌ 验证失败: ${domain} (Status: ${res.status})`);
                failedList.push({ domain, reason: res.status });
            }
            await sleep(100);
        }

        logFn(`📊 校验结束。通过: ${verifiedList.length}, 失败: ${failedList.length}`);

        if (failedList.length > 0) {
            logFn('---------- 失败列表 ----------');
            failedList.forEach(item => logFn(`🚫 ${item.domain} (${item.reason})`));
            logFn('-----------------------------');
        }

        if (verifiedList.length === 0) {
            logFn('❌ 没有通过校验的域名，停止写入。');
            return;
        }

        // E. 写入与去重
        const allInputs = getAllDomainInputs();
        const existingDomains = new Set(allInputs.map(i => i.value).filter(v => v).map(cleanDomain));
        const finalDomains = [...new Set(verifiedList.filter(d => !existingDomains.has(d)))];

        logFn(`📝 排除已存在域名，准备写入 ${finalDomains.length} 个...`);

        if (finalDomains.length === 0) {
            logFn('✅ 所有域名均已存在，无需写入。');
            return;
        }

        // F. 补位逻辑
        let emptyInputs = allInputs.filter(i => !i.value);
        if (emptyInputs.length < finalDomains.length) {
            const diff = finalDomains.length - emptyInputs.length;
            logFn(`➕ 正在点击添加按钮补足 ${diff} 个空位...`);

            const addBtn = [
                container.querySelector('.config_info_item_opr.icon_add'),
                container.querySelector('.icon_add'),
                ...Array.from(container.querySelectorAll('button, a')).filter(b => /添加|新增|\+/.test(b.innerText))
            ].find(isVisible);

            if (addBtn) {
                for (let i = 0; i < diff; i++) {
                    addBtn.click();
                    await sleep(200);
                }
                emptyInputs = getAllDomainInputs().filter(i => !i.value);
            } else {
                logFn('❌ 未找到添加按钮，只能填充现有空位。');
            }
        }

        // G. 循环写入
        for (let i = 0; i < finalDomains.length; i++) {
            const domain = finalDomains[i];
            const inputEl = emptyInputs[i];
            if (inputEl) {
                logFn(`🖊️ 写入: ${domain}`);
                nativeInput(inputEl, domain);
                await sleep(100);
            }
        }

        logFn('✅ 执行完毕！请手动点击保存。');
    }

    // --- 3. UI 渲染逻辑 ---
    function renderUI() {
        if (document.getElementById(BTN_ID)) return;

        const btn = document.createElement('button');
        btn.id = BTN_ID;
        btn.innerText = '🛠️ 批量添加域名';
        btn.style.cssText = `
            position: fixed; bottom: 150px; right: 20px; z-index: 2147483647;
            background: linear-gradient(135deg, #07c160 0%, #0ebf5c 100%);
            color: white; border: none; padding: 12px 24px;
            border-radius: 30px; box-shadow: 0 8px 20px rgba(7, 193, 96, 0.4);
            cursor: pointer; font-weight: bold; font-size: 14px;
            transition: all 0.3s;
        `;

        btn.onmouseover = () => { btn.style.transform = 'translateY(-2px)'; btn.style.boxShadow = '0 12px 24px rgba(7, 193, 96, 0.5)'; };
        btn.onmouseout = () => { btn.style.transform = 'translateY(0)'; btn.style.boxShadow = '0 8px 20px rgba(7, 193, 96, 0.4)'; };
        document.body.appendChild(btn);

        // 创建 Modal
        const modalId = 'wx-helper-prod-modal';
        let modal = document.getElementById(modalId);

        if(!modal) {
            modal = document.createElement('div');
            modal.id = modalId;
            modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:none;z-index:2147483648;justify-content:center;align-items:center;backdrop-filter:blur(2px);';
            modal.innerHTML = `
                <div style="background:white;padding:30px;width:600px;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,0.2);">
                    <h3 style="margin-top:0;color:#333;">🛡️ 业务域名智能添加助手</h3>
                    <p style="font-size:13px;color:#666;margin-bottom:15px;">粘贴域名列表 (会自动检测校验文件连通性，仅通过的才会被添加)</p>
                    <textarea id="domainInput" style="width:100%;height:150px;padding:12px;border:1px solid #ddd;border-radius:8px;font-family:monospace;background:#f9f9f9;resize:vertical;" placeholder="https://example.com\nwww.test.com"></textarea>
                    <div style="text-align:right;margin-top:20px;">
                        <button id="closeBtn" style="padding:10px 20px;margin-right:10px;border:1px solid #ddd;background:white;border-radius:6px;cursor:pointer;">关闭</button>
                        <button id="runBtn" style="padding:10px 24px;background:#07c160;color:white;border:none;border-radius:6px;cursor:pointer;font-weight:bold;">开始执行</button>
                    </div>
                    <div id="statusLog" style="margin-top:15px;height:150px;overflow-y:auto;background:#f5f5f5;padding:10px;font-size:12px;border:1px solid #eee;display:none;"></div>
                </div>
            `;
            document.body.appendChild(modal);

            // 绑定关闭
            modal.querySelector('#closeBtn').onclick = () => modal.style.display = 'none';

            // 绑定运行
            modal.querySelector('#runBtn').onclick = async () => {
                const text = modal.querySelector('#domainInput').value;
                const list = text.split(/[\n,]+/).map(t=>t.trim()).filter(t=>t);

                if(!list.length) return alert('请输入域名');

                const runBtn = modal.querySelector('#runBtn');
                runBtn.disabled = true;
                runBtn.innerText = '正在执行...';

                const logDiv = modal.querySelector('#statusLog');
                logDiv.style.display = 'block';
                logDiv.innerHTML = '';

                const logFn = (msg) => {
                    const d = document.createElement('div');
                    d.innerText = msg;
                    if(msg.includes('❌') || msg.includes('🚫')) d.style.color = '#ff4d4f';
                    if(msg.includes('✅')) d.style.color = '#07c160';
                    logDiv.appendChild(d);
                    logDiv.scrollTop = logDiv.scrollHeight;
                };

                try {
                    await executeBatchLogic(list, logFn);

                    runBtn.innerText = '完成! (2秒后关闭)';
                    runBtn.style.background = '#1aad19';
                    setTimeout(() => {
                        modal.style.display = 'none';
                        runBtn.disabled = false;
                        runBtn.innerText = '开始执行';
                        runBtn.style.background = '#07c160';
                    }, 2000);
                } catch (e) {
                    console.error(e);
                    logFn('❌ 执行异常: ' + e.message);
                    runBtn.innerText = '出错中止';
                    runBtn.disabled = false;
                    runBtn.style.background = '#ff4d4f';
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

    // 心跳检测，防止 SPA 切换页面导致按钮消失
    setInterval(renderUI, 1500);
    renderUI();
})();