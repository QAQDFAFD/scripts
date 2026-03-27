// ==UserScript==
// @name         倒计时模块
// @namespace    http://tampermonkey.net/
// @version      1.5
// @description  在任意网页上显示一个可拖动、可侧边折叠的倒计时模块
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
    var preset = parseInt(GM_getValue(STORAGE_KEY, DEFAULT_MINUTES)) || DEFAULT_MINUTES
    var total = preset * 60
    var remaining = total
    var timer = null
    var running = false
    var alerting = false
    var alertTid = null
    var collapsed = true // 初始为折叠态
    var colSide = 'right' // 初始折叠到右侧

    // ── 样式 ─────────────────────────────────────────────────────────────────
    var css = [
      // 外层定位容器（折叠态初始贴左边）
      '#tm-cd-wrap{',
      'all:unset;position:fixed!important;top:50%!important;left:0!important;',
      'transform:translateY(-50%)!important;',
      'z-index:2147483647!important;display:block!important;',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif!important;',
      'user-select:none!important;',
      '}',

      // 展开态：取消 transform，默认由 JS 决定展开到左上或右上
      '#tm-cd-wrap.tm-expanded{',
      'transform:none!important;',
      'top:20px!important;',
      '}',

      // 折叠态贴边
      '#tm-cd-wrap.tm-snap-left{left:0!important;right:unset!important;top:50%!important;transform:translateY(-50%)!important;}',
      '#tm-cd-wrap.tm-snap-right{right:0!important;left:unset!important;top:50%!important;transform:translateY(-50%)!important;}',

      // ── 折叠态：胶囊侧边标签 ──────────────────────────────────────────────
      '#tm-cd-tab{',
      'display:flex!important;align-items:center!important;justify-content:center!important;',
      'background:linear-gradient(180deg,#2a2a4a,#1a1a3a)!important;',
      'border:1px solid rgba(255,255,255,.13)!important;',
      // 左侧贴边时右侧有圆角，形成胶囊感
      'border-radius:0 10px 10px 0!important;',
      'border-left:none!important;',
      'padding:14px 7px!important;',
      'cursor:pointer!important;',
      'box-shadow:2px 0 16px rgba(0,0,0,.45)!important;',
      'transition:background .2s,box-shadow .2s,padding .2s!important;',
      'writing-mode:vertical-rl!important;',
      'text-orientation:mixed!important;',
      '}',
      '#tm-cd-tab:hover{',
      'background:linear-gradient(180deg,#323260,#22224a)!important;',
      'box-shadow:3px 0 20px rgba(0,0,0,.55)!important;',
      'padding:14px 9px!important;',
      '}',
      // 右侧贴边时翻转圆角
      '#tm-cd-wrap.tm-snap-right #tm-cd-tab{',
      'border-radius:10px 0 0 10px!important;',
      'border-left:1px solid rgba(255,255,255,.13)!important;',
      'border-right:none!important;',
      'box-shadow:-2px 0 16px rgba(0,0,0,.45)!important;',
      '}',
      '#tm-cd-wrap.tm-snap-right #tm-cd-tab:hover{',
      'box-shadow:-3px 0 20px rgba(0,0,0,.55)!important;',
      '}',

      // 折叠态时间文字
      '#tm-cd-tab-time{',
      'font-size:14px!important;font-weight:700!important;',
      'letter-spacing:1.5px!important;color:#c8d8ff!important;',
      'font-variant-numeric:tabular-nums!important;',
      'text-shadow:0 0 10px rgba(100,140,255,.4)!important;',
      'transition:color .3s!important;',
      'line-height:1!important;',
      '}',
      '#tm-cd-tab-time.tm-zero{color:#ff6b6b!important;text-shadow:0 0 12px rgba(255,80,80,.6)!important;}',

      // 折叠态归零闪烁
      '#tm-cd-tab.tm-alert{animation:tm-tab-flash .5s ease-in-out infinite alternate!important;}',
      '@keyframes tm-tab-flash{',
      'from{background:linear-gradient(180deg,#2a2a4a,#1a1a3a);border-color:rgba(255,80,80,.2);}',
      'to  {background:linear-gradient(180deg,#4a1a1a,#3a1010);border-color:rgba(255,80,80,.8);}',
      '}',

      // ── 展开态卡片 ────────────────────────────────────────────────────────
      '#tm-cd-box{',
      'position:relative!important;display:block!important;',
      'background:linear-gradient(145deg,#1c1c2e,#16213e 55%,#0f3460)!important;',
      'border:1px solid rgba(255,255,255,.11)!important;',
      'border-radius:14px!important;',
      'padding:10px 12px 10px!important;',
      'width:152px!important;box-sizing:border-box!important;',
      'box-shadow:0 6px 24px rgba(0,0,0,.55)!important;',
      'cursor:move!important;',
      'transition:box-shadow .2s!important;',
      '}',
      '#tm-cd-box:hover{box-shadow:0 10px 32px rgba(0,0,0,.65)!important;}',

      // 展开态归零闪烁
      '#tm-cd-box.tm-alert{animation:tm-flash .5s ease-in-out infinite alternate!important;}',
      '@keyframes tm-flash{',
      'from{border-color:rgba(255,80,80,.25);box-shadow:0 6px 24px rgba(0,0,0,.55);}',
      'to  {border-color:rgba(255,80,80,.9);box-shadow:0 0 24px 6px rgba(255,80,80,.55);}',
      '}',

      // 关闭按钮
      '#tm-cd-close{',
      'all:unset!important;',
      'position:absolute!important;top:-7px!important;right:-7px!important;',
      'width:18px!important;height:18px!important;',
      'background:rgba(60,60,80,.9)!important;',
      'border:1px solid rgba(255,255,255,.18)!important;border-radius:50%!important;',
      'display:flex!important;align-items:center!important;justify-content:center!important;',
      'font-size:10px!important;line-height:1!important;',
      'color:rgba(255,255,255,.7)!important;cursor:pointer!important;',
      'opacity:0!important;transition:opacity .18s,background .15s!important;',
      'pointer-events:none!important;',
      '}',
      '#tm-cd-box:hover #tm-cd-close{opacity:1!important;pointer-events:auto!important;}',
      '#tm-cd-close:hover{background:rgba(220,60,60,.85)!important;color:#fff!important;}',

      // 折叠按钮（左右各一）
      '.tm-cd-fold{',
      'all:unset!important;',
      'position:absolute!important;top:50%!important;transform:translateY(-50%)!important;',
      'width:14px!important;height:32px!important;',
      'background:rgba(100,140,255,.12)!important;',
      'border:1px solid rgba(100,140,255,.22)!important;',
      'border-radius:4px!important;',
      'display:flex!important;align-items:center!important;justify-content:center!important;',
      'font-size:10px!important;color:rgba(180,200,255,.45)!important;',
      'cursor:pointer!important;',
      'opacity:0!important;transition:opacity .18s,background .15s,color .15s!important;',
      'pointer-events:none!important;',
      '}',
      '#tm-cd-fold-l{left:-16px!important;}',
      '#tm-cd-fold-r{right:-16px!important;}',
      '#tm-cd-box:hover .tm-cd-fold{opacity:1!important;pointer-events:auto!important;}',
      '.tm-cd-fold:hover{background:rgba(100,140,255,.3)!important;color:rgba(200,220,255,.9)!important;}',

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
      '#tm-cd-display.tm-zero{color:#ff6b6b!important;text-shadow:0 0 18px rgba(255,80,80,.6)!important;}',

      // 设置行
      '#tm-cd-preset{display:flex!important;align-items:center!important;gap:4px!important;margin-bottom:8px!important;}',
      '#tm-cd-preset label{color:rgba(255,255,255,.35)!important;font-size:10px!important;white-space:nowrap!important;}',
      '#tm-cd-preset span{color:rgba(255,255,255,.35)!important;font-size:10px!important;}',

      // 输入框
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

      // 操作按钮行
      '#tm-cd-btns{display:flex!important;gap:6px!important;}',
      '.tm-cd-btn{',
      'all:unset!important;flex:1!important;text-align:center!important;',
      'border-radius:7px!important;font-size:11px!important;font-weight:700!important;',
      'padding:6px 0!important;cursor:pointer!important;',
      'transition:opacity .15s,transform .1s!important;display:block!important;',
      '}',
      '.tm-cd-btn:active{transform:scale(.95)!important;}',
      '#tm-cd-start{background:linear-gradient(135deg,#4f8ef7,#6c63ff)!important;color:#fff!important;box-shadow:0 2px 10px rgba(79,142,247,.35)!important;}',
      '#tm-cd-start:hover{opacity:.83!important;}',
      '#tm-cd-pause{background:linear-gradient(135deg,#f7a94f,#f76f4f)!important;color:#fff!important;box-shadow:0 2px 10px rgba(247,169,79,.35)!important;}',
      '#tm-cd-pause:hover{opacity:.83!important;}',
      '#tm-cd-reset{background:rgba(255,255,255,.07)!important;border:1px solid rgba(255,255,255,.13)!important;color:rgba(255,255,255,.55)!important;}',
      '#tm-cd-reset:hover{background:rgba(255,255,255,.13)!important;}',

      // 展开态卡片默认隐藏，由 JS 控制显示
      '#tm-cd-wrap:not(.tm-expanded) #tm-cd-box{display:none!important;}'
    ].join('')

    var styleEl = document.createElement('style')
    styleEl.id = 'tm-cd-style'
    styleEl.textContent = css
    ;(document.head || document.documentElement).appendChild(styleEl)

    // ── DOM ──────────────────────────────────────────────────────────────────
    var wrap = document.createElement('div')
    wrap.id = 'tm-cd-wrap'
    wrap.innerHTML = [
      // 折叠态：胶囊 tab
      '<div id="tm-cd-tab">',
      '<span id="tm-cd-tab-time">00:00</span>',
      '</div>',
      // 展开态：完整卡片（初始隐藏）
      '<div id="tm-cd-box" style="display:none!important">',
      '<button id="tm-cd-close" title="隐藏">✕</button>',
      '<button class="tm-cd-fold" id="tm-cd-fold-l" title="折叠到左侧">‹</button>',
      '<button class="tm-cd-fold" id="tm-cd-fold-r" title="折叠到右侧">›</button>',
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
      '</div>'
    ].join('')

    document.body.appendChild(wrap)

    var tab = document.getElementById('tm-cd-tab')
    var tabTime = document.getElementById('tm-cd-tab-time')
    var box = document.getElementById('tm-cd-box')
    var display = document.getElementById('tm-cd-display')
    var input = document.getElementById('tm-cd-input')
    var startBtn = document.getElementById('tm-cd-start')
    var pauseBtn = document.getElementById('tm-cd-pause')
    var resetBtn = document.getElementById('tm-cd-reset')
    var applyBtn = document.getElementById('tm-cd-apply')
    var closeBtn = document.getElementById('tm-cd-close')
    var foldL = document.getElementById('tm-cd-fold-l')
    var foldR = document.getElementById('tm-cd-fold-r')

    // ── 工具 ─────────────────────────────────────────────────────────────────
    function fmt(s) {
      var m = Math.floor(s / 60),
        sec = s % 60
      return (m < 10 ? '0' + m : m) + ':' + (sec < 10 ? '0' + sec : sec)
    }

    function updateDisplay() {
      var t = fmt(remaining)
      display.textContent = t
      tabTime.textContent = t
      var isZero = remaining === 0
      display.classList[isZero ? 'add' : 'remove']('tm-zero')
      tabTime.classList[isZero ? 'add' : 'remove']('tm-zero')
    }

    function stopAlert() {
      if (alertTid) {
        clearTimeout(alertTid)
        alertTid = null
      }
      box.classList.remove('tm-alert')
      tab.classList.remove('tm-alert')
      alerting = false
    }

    function startAlert() {
      if (alerting) return
      alerting = true
      box.classList.add('tm-alert')
      tab.classList.add('tm-alert')
      alertTid = setTimeout(stopAlert, 10000)
    }

    function stopTimer() {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
    }

    function tick() {
      if (remaining <= 0) {
        stopTimer()
        running = false
        startBtn.style.removeProperty('display')
        pauseBtn.style.setProperty('display', 'none', 'important')
        startAlert()
        return
      }
      remaining--
      updateDisplay()
    }

    function applyPreset() {
      var val = parseInt(input.value, 10)
      if (!val || val < 1) return
      stopTimer()
      stopAlert()
      GM_setValue(STORAGE_KEY, val)
      total = val * 60
      remaining = total
      running = false
      startBtn.style.removeProperty('display')
      pauseBtn.style.setProperty('display', 'none', 'important')
      updateDisplay()
    }

    // ── 折叠 / 展开 ──────────────────────────────────────────────────────────
    function collapse(side) {
      collapsed = true
      colSide = side
      // 切换显示
      box.style.setProperty('display', 'none', 'important')
      tab.style.removeProperty('display')
      // 贴边 class
      wrap.classList.remove('tm-expanded', 'tm-snap-left', 'tm-snap-right')
      wrap.classList.add(side === 'left' ? 'tm-snap-left' : 'tm-snap-right')
      // 清除内联定位，让 CSS class 接管
      wrap.style.removeProperty('left')
      wrap.style.removeProperty('right')
      wrap.style.removeProperty('top')
      wrap.style.removeProperty('transform')
      // 右侧时 tab 圆角已由 CSS 处理
    }

    function expand() {
      collapsed = false
      // 切换显示
      tab.style.setProperty('display', 'none', 'important')
      box.style.removeProperty('display')
      // 定位
      wrap.classList.remove('tm-snap-left', 'tm-snap-right')
      wrap.classList.add('tm-expanded')
      if (colSide === 'left') {
        wrap.style.setProperty('left', '20px', 'important')
        wrap.style.setProperty('right', 'unset', 'important')
      } else {
        wrap.style.setProperty('right', '20px', 'important')
        wrap.style.setProperty('left', 'unset', 'important')
      }
      wrap.style.setProperty('top', '20px', 'important')
      wrap.style.removeProperty('transform')
    }

    // ── 事件 ─────────────────────────────────────────────────────────────────
    foldL.addEventListener('click', function (e) {
      e.stopPropagation()
      collapse('left')
    })
    foldR.addEventListener('click', function (e) {
      e.stopPropagation()
      collapse('right')
    })

    startBtn.addEventListener('click', function () {
      if (running) return
      if (remaining <= 0) remaining = total
      stopAlert()
      running = true
      startBtn.style.setProperty('display', 'none', 'important')
      pauseBtn.style.removeProperty('display')
      timer = setInterval(tick, 1000)
    })

    pauseBtn.addEventListener('click', function () {
      if (!running) return
      stopTimer()
      running = false
      startBtn.style.removeProperty('display')
      pauseBtn.style.setProperty('display', 'none', 'important')
    })

    resetBtn.addEventListener('click', function () {
      stopTimer()
      stopAlert()
      running = false
      remaining = total
      startBtn.style.removeProperty('display')
      pauseBtn.style.setProperty('display', 'none', 'important')
      updateDisplay()
    })

    applyBtn.addEventListener('click', applyPreset)
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') applyPreset()
    })
    closeBtn.addEventListener('click', function (e) {
      e.stopPropagation()
      wrap.style.setProperty('display', 'none', 'important')
    })

    // ── 拖动 ─────────────────────────────────────────────────────────────────
    var dragging = false
    var didDrag = false // 区分「点击」和「拖动」
    var dragOffsetX = 0
    var dragOffsetY = 0

    // 展开态：整个卡片可拖动
    box.addEventListener('mousedown', function (e) {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'INPUT') return
      e.preventDefault()
      dragging = true
      didDrag = false
      var rect = wrap.getBoundingClientRect()
      dragOffsetX = e.clientX - rect.left
      dragOffsetY = e.clientY - rect.top
    })

    // 折叠态：tab 可沿 Y 轴拖动
    tab.addEventListener('mousedown', function (e) {
      e.preventDefault()
      dragging = true
      didDrag = false
      var rect = wrap.getBoundingClientRect()
      dragOffsetY = e.clientY - rect.top
    })

    document.addEventListener('mousemove', function (e) {
      if (!dragging) return
      didDrag = true

      if (collapsed) {
        // 折叠态：只允许 Y 轴移动，X 轴贴边不变
        var y = Math.max(0, Math.min(e.clientY - dragOffsetY, window.innerHeight - wrap.offsetHeight))
        // 清除 transform（translateY(-50%)），改用绝对 top
        wrap.style.setProperty('transform', 'none', 'important')
        wrap.style.setProperty('top', y + 'px', 'important')
      } else {
        // 展开态：自由拖动
        var x = Math.max(0, Math.min(e.clientX - dragOffsetX, window.innerWidth - wrap.offsetWidth))
        var y = Math.max(0, Math.min(e.clientY - dragOffsetY, window.innerHeight - wrap.offsetHeight))
        wrap.style.setProperty('right', 'unset', 'important')
        wrap.style.setProperty('left', x + 'px', 'important')
        wrap.style.setProperty('top', y + 'px', 'important')
      }
    })

    document.addEventListener('mouseup', function () {
      dragging = false
      // 折叠态：松手后若未发生拖动则触发展开（正常点击）
      // 展开逻辑已在 tab click 事件中处理，此处无需额外操作
    })

    // 折叠态 tab 的点击展开：只在没有发生拖动时触发
    tab.addEventListener('click', function () {
      if (didDrag) {
        didDrag = false
        return
      }
      expand()
    })

    // ── 初始化：直接进入折叠态贴右上角 ───────────────────────────────────────
    wrap.classList.add('tm-snap-right')
    wrap.style.setProperty('top', '20px', 'important')
    wrap.style.setProperty('transform', 'none', 'important')
    wrap.style.setProperty('right', '0', 'important')
    wrap.style.setProperty('left', 'unset', 'important')
    updateDisplay()
  }, 500)
})()
