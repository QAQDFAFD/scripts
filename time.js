// ==UserScript==
// @name         倒计时模块
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  在任意网页上显示一个可拖动的倒计时模块
// @author       You
// @match        *://*/*
// @run-at       document-end
// @grant        GM_setValue
// @grant        GM_getValue
// ==/UserScript==

;(function () {
  'use strict'

  const STORAGE_KEY = 'tm_countdown_preset'
  const DEFAULT_MINUTES = 10

  setTimeout(function () {
    if (!document.body) return
    if (document.getElementById('tm-cd-wrap')) return

    // ── 状态 ────────────────────────────────────────────────────────────────
    var preset    = parseInt(GM_getValue(STORAGE_KEY, DEFAULT_MINUTES)) || DEFAULT_MINUTES
    var total     = preset * 60
    var remaining = total
    var timer     = null
    var running   = false
    var alerting  = false
    var alertTid  = null

    // ── 样式 ─────────────────────────────────────────────────────────────────
    var css = [
      // 外层定位容器
      '#tm-cd-wrap{',
        'all:unset;position:fixed!important;top:20px!important;left:20px!important;',
        'z-index:2147483647!important;display:block!important;',
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif!important;',
        'user-select:none!important;',
      '}',

      // 卡片主体
      '#tm-cd-box{',
        'position:relative!important;display:block!important;',
        'background:linear-gradient(145deg,#1c1c2e,#16213e 55%,#0f3460)!important;',
        'border:1px solid rgba(255,255,255,.11)!important;',
        'border-radius:14px!important;',
        'padding:10px 12px 10px!important;',
        'width:152px!important;box-sizing:border-box!important;',
        'box-shadow:0 6px 24px rgba(0,0,0,.55)!important;',
        'cursor:move!important;transition:box-shadow .2s!important;',
      '}',
      '#tm-cd-box:hover{box-shadow:0 10px 32px rgba(0,0,0,.65)!important;}',

      // 归零闪烁动画
      '#tm-cd-box.tm-alert{animation:tm-flash .5s ease-in-out infinite alternate!important;}',
      '@keyframes tm-flash{',
        'from{border-color:rgba(255,80,80,.25);box-shadow:0 6px 24px rgba(0,0,0,.55);}',
        'to  {border-color:rgba(255,80,80,.9);box-shadow:0 0 24px 6px rgba(255,80,80,.55);}',
      '}',

      // 关闭按钮：悬浮在卡片右上角，默认隐藏，hover 卡片时出现
      '#tm-cd-close{',
        'all:unset!important;',
        'position:absolute!important;top:-7px!important;right:-7px!important;',
        'width:18px!important;height:18px!important;',
        'background:rgba(60,60,80,.9)!important;',
        'border:1px solid rgba(255,255,255,.18)!important;',
        'border-radius:50%!important;',
        'display:flex!important;align-items:center!important;justify-content:center!important;',
        'font-size:10px!important;line-height:1!important;',
        'color:rgba(255,255,255,.7)!important;',
        'cursor:pointer!important;',
        'opacity:0!important;',
        'transition:opacity .18s,background .15s!important;',
        'pointer-events:none!important;',
      '}',
      '#tm-cd-box:hover #tm-cd-close{opacity:1!important;pointer-events:auto!important;}',
      '#tm-cd-close:hover{background:rgba(220,60,60,.85)!important;color:#fff!important;}',

      // 时间数字
      '#tm-cd-display{',
        'display:block!important;text-align:center!important;',
        'font-size:38px!important;font-weight:700!important;',
        'letter-spacing:2px!important;color:#dde8ff!important;',
        'font-variant-numeric:tabular-nums!important;line-height:1!important;',
        'margin-bottom:8px!important;',
        'text-shadow:0 0 16px rgba(100,140,255,.3)!important;',
        'transition:color .3s,text-shadow .3s!important;',
      '}',
      '#tm-cd-display.tm-zero{',
        'color:#ff6b6b!important;',
        'text-shadow:0 0 18px rgba(255,80,80,.6)!important;',
      '}',

      // 设置行
      '#tm-cd-preset{',
        'display:flex!important;align-items:center!important;',
        'gap:4px!important;margin-bottom:8px!important;',
      '}',
      '#tm-cd-preset label{',
        'color:rgba(255,255,255,.35)!important;font-size:10px!important;',
        'white-space:nowrap!important;',
      '}',
      '#tm-cd-preset span{color:rgba(255,255,255,.35)!important;font-size:10px!important;}',

      // 分钟输入框
      '#tm-cd-input{',
        'all:unset!important;width:34px!important;',
        'background:rgba(255,255,255,.07)!important;',
        'border:1px solid rgba(255,255,255,.15)!important;border-radius:5px!important;',
        'color:#fff!important;font-size:12px!important;font-weight:600!important;',
        'text-align:center!important;padding:2px 0!important;box-sizing:border-box!important;',
        'cursor:text!important;transition:border-color .15s!important;',
      '}',
      '#tm-cd-input:focus{border-color:rgba(100,140,255,.75)!important;outline:none!important;}',
      '#tm-cd-input::-webkit-inner-spin-button,#tm-cd-input::-webkit-outer-spin-button{-webkit-appearance:none!important;}',

      // 应用按钮
      '#tm-cd-apply{',
        'all:unset!important;margin-left:auto!important;',
        'background:rgba(100,140,255,.18)!important;',
        'border:1px solid rgba(100,140,255,.32)!important;border-radius:4px!important;',
        'color:rgba(170,195,255,.85)!important;font-size:10px!important;font-weight:600!important;',
        'padding:2px 7px!important;cursor:pointer!important;white-space:nowrap!important;',
        'transition:background .15s!important;',
      '}',
      '#tm-cd-apply:hover{background:rgba(100,140,255,.32)!important;}',

      // 按钮行
      '#tm-cd-btns{display:flex!important;gap:6px!important;}',
      '.tm-cd-btn{',
        'all:unset!important;flex:1!important;text-align:center!important;',
        'border-radius:7px!important;font-size:11px!important;font-weight:700!important;',
        'padding:6px 0!important;cursor:pointer!important;',
        'transition:opacity .15s,transform .1s!important;display:block!important;',
      '}',
      '.tm-cd-btn:active{transform:scale(.95)!important;}',

      '#tm-cd-start{',
        'background:linear-gradient(135deg,#4f8ef7,#6c63ff)!important;',
        'color:#fff!important;box-shadow:0 2px 10px rgba(79,142,247,.35)!important;',
      '}',
      '#tm-cd-start:hover{opacity:.83!important;}',

      '#tm-cd-pause{',
        'background:linear-gradient(135deg,#f7a94f,#f76f4f)!important;',
        'color:#fff!important;box-shadow:0 2px 10px rgba(247,169,79,.35)!important;',
      '}',
      '#tm-cd-pause:hover{opacity:.83!important;}',

      '#tm-cd-reset{',
        'background:rgba(255,255,255,.07)!important;',
        'border:1px solid rgba(255,255,255,.13)!important;',
        'color:rgba(255,255,255,.55)!important;',
      '}',
      '#tm-cd-reset:hover{background:rgba(255,255,255,.13)!important;}',
    ].join('')

    var styleEl = document.createElement('style')
    styleEl.id  = 'tm-cd-style'
    styleEl.textContent = css
    ;(document.head || document.documentElement).appendChild(styleEl)

    // ── DOM ──────────────────────────────────────────────────────────────────
    var wrap = document.createElement('div')
    wrap.id = 'tm-cd-wrap'
    wrap.innerHTML = [
      '<div id="tm-cd-box">',
        '<button id="tm-cd-close" title="隐藏">✕</button>',
        '<div id="tm-cd-display">00:00</div>',
        '<div id="tm-cd-preset">',
          '<label>时长</label>',
          '<input id="tm-cd-input" type="number" min="1" max="999" value="' + preset + '" />',
          '<span>min</span>',
          '<button id="tm-cd-apply">应用</button>',
        '</div>',
        '<div id="tm-cd-btns">',
          '<button class="tm-cd-btn" id="tm-cd-start">开始</button>',
          '<button class="tm-cd-btn" id="tm-cd-pause" style="display:none">暂停</button>',
          '<button class="tm-cd-btn" id="tm-cd-reset">重置</button>',
        '</div>',
      '</div>',
    ].join('')

    document.body.appendChild(wrap)

    var box      = document.getElementById('tm-cd-box')
    var display  = document.getElementById('tm-cd-display')
    var input    = document.getElementById('tm-cd-input')
    var startBtn = document.getElementById('tm-cd-start')
    var pauseBtn = document.getElementById('tm-cd-pause')
    var resetBtn = document.getElementById('tm-cd-reset')
    var applyBtn = document.getElementById('tm-cd-apply')
    var closeBtn = document.getElementById('tm-cd-close')

    // ── 工具 ─────────────────────────────────────────────────────────────────
    function fmt(s) {
      var m   = Math.floor(s / 60)
      var sec = s % 60
      return (m < 10 ? '0' + m : m) + ':' + (sec < 10 ? '0' + sec : sec)
    }

    function updateDisplay() {
      display.textContent = fmt(remaining)
      display.classList[remaining === 0 ? 'add' : 'remove']('tm-zero')
    }

    function stopAlert() {
      if (alertTid) { clearTimeout(alertTid); alertTid = null }
      box.classList.remove('tm-alert')
      alerting = false
    }

    function startAlert() {
      if (alerting) return
      alerting = true
      box.classList.add('tm-alert')
      alertTid = setTimeout(stopAlert, 10000)
    }

    function stopTimer() {
      if (timer) { clearInterval(timer); timer = null }
    }

    function tick() {
      if (remaining <= 0) {
        stopTimer(); running = false
        startBtn.style.removeProperty('display')
        pauseBtn.style.setProperty('display', 'none', 'important')
        startAlert(); return
      }
      remaining--
      updateDisplay()
    }

    function applyPreset() {
      var val = parseInt(input.value, 10)
      if (!val || val < 1) return
      stopTimer(); stopAlert()
      GM_setValue(STORAGE_KEY, val)
      total = val * 60; remaining = total; running = false
      startBtn.style.removeProperty('display')
      pauseBtn.style.setProperty('display', 'none', 'important')
      updateDisplay()
    }

    // ── 事件 ─────────────────────────────────────────────────────────────────
    startBtn.addEventListener('click', function () {
      if (running) return
      if (remaining <= 0) remaining = total
      stopAlert(); running = true
      startBtn.style.setProperty('display', 'none', 'important')
      pauseBtn.style.removeProperty('display')
      timer = setInterval(tick, 1000)
    })

    pauseBtn.addEventListener('click', function () {
      if (!running) return
      stopTimer(); running = false
      startBtn.style.removeProperty('display')
      pauseBtn.style.setProperty('display', 'none', 'important')
    })

    resetBtn.addEventListener('click', function () {
      stopTimer(); stopAlert(); running = false
      remaining = total
      startBtn.style.removeProperty('display')
      pauseBtn.style.setProperty('display', 'none', 'important')
      updateDisplay()
    })

    applyBtn.addEventListener('click', applyPreset)
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') applyPreset() })
    closeBtn.addEventListener('click', function () {
      wrap.style.setProperty('display', 'none', 'important')
    })

    // ── 拖动 ─────────────────────────────────────────────────────────────────
    var dragging = false, dragOffsetX = 0, dragOffsetY = 0

    box.addEventListener('mousedown', function (e) {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return
      e.preventDefault()
      dragging = true
      var rect = wrap.getBoundingClientRect()
      dragOffsetX = e.clientX - rect.left
      dragOffsetY = e.clientY - rect.top
    })

    document.addEventListener('mousemove', function (e) {
      if (!dragging) return
      var x = Math.max(0, Math.min(e.clientX - dragOffsetX, window.innerWidth  - wrap.offsetWidth))
      var y = Math.max(0, Math.min(e.clientY - dragOffsetY, window.innerHeight - wrap.offsetHeight))
      wrap.style.setProperty('right', 'unset', 'important')
      wrap.style.setProperty('left',  x + 'px', 'important')
      wrap.style.setProperty('top',   y + 'px', 'important')
    })

    document.addEventListener('mouseup', function () { dragging = false })

    // ── 初始化 ────────────────────────────────────────────────────────────────
    updateDisplay()

  }, 500)
})()
