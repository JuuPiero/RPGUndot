/** The UI's stylesheet: illuminated-manuscript look (parchment panels, gold filigree frames, ink serif type, wax-red accents). */
export const CSS = `
#fb-ui { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 20; user-select: none;
  font-family: 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif; color: #f3e7c9; }
#fb-ui * { box-sizing: border-box; }
#fb-panel { position: absolute; left: 0; top: 0; width: 1280px; height: 720px; transform-origin: 0 0; }
#fb-ui .hidden { display: none !important; }
#fb-ui em { color: #ffd77a; font-style: normal; }
#fb-ui .num { font-variant-numeric: tabular-nums; }

/* ---- frames ---- */
.fb-frame { position: absolute; pointer-events: auto;
  background: linear-gradient(180deg, rgba(28,22,34,.92), rgba(16,12,22,.94));
  border: 2px solid #b8924a; border-radius: 6px;
  box-shadow: 0 0 0 1px #2a1c0c, 0 0 0 4px rgba(184,146,74,.25), 0 10px 30px rgba(0,0,0,.55), inset 0 0 24px rgba(184,146,74,.12); }
.fb-frame::before, .fb-frame::after { content: ''; position: absolute; width: 18px; height: 18px; border: 2px solid #e2c178; pointer-events: none; }
.fb-frame::before { left: -5px; top: -5px; border-right: none; border-bottom: none; border-radius: 4px 0 0 0; }
.fb-frame::after { right: -5px; bottom: -5px; border-left: none; border-top: none; border-radius: 0 0 4px 0; }
.fb-parch { background: linear-gradient(180deg, #efe0bb, #dcc595); color: #3a2614; border-color: #8a6a32;
  box-shadow: 0 0 0 1px #2a1c0c, 0 0 0 4px rgba(120,86,34,.35), 0 12px 32px rgba(0,0,0,.55), inset 0 0 40px rgba(120,80,30,.35); }
.fb-parch em { color: #8b1a1a !important; }
.fb-title { font-variant: small-caps; letter-spacing: .12em; color: #e9c97f; font-size: 18px; padding: 8px 16px 6px;
  border-bottom: 1px solid rgba(226,193,120,.35); text-shadow: 0 1px 0 #000; }

/* ---- lists ---- */
.fb-list { min-width: 220px; padding: 6px 0 8px; animation: fbIn .18s ease-out; }
.fb-list.inactive { opacity: .55; filter: saturate(.6); }
.fb-li { position: relative; display: flex; align-items: center; gap: 10px; padding: 6px 18px 6px 30px; font-size: 18px; cursor: pointer; white-space: nowrap; }
.fb-li.sel { background: linear-gradient(90deg, rgba(226,193,120,.28), rgba(226,193,120,0)); color: #fff4d6; }
.fb-li.sel::before { content: '❧'; position: absolute; left: 9px; color: #f0cf80; animation: fbBob .8s ease-in-out infinite alternate; }
.fb-li.disabled { color: #8c8070; }
.fb-li .r { margin-left: auto; color: #e2c178; padding-left: 18px; }
.fb-li .tag { font-size: 12px; padding: 1px 6px; border: 1px solid #b8924a; border-radius: 3px; color: #e2c178; }
.fb-li img { width: 28px; height: 28px; image-rendering: pixelated; border-radius: 3px; }
.fb-more { text-align: center; font-size: 11px; color: #b8924a; }
.fb-desc { border-top: 1px solid rgba(226,193,120,.3); margin-top: 6px; padding: 8px 16px 2px; font-size: 15px; color: #d9c9a6; white-space: normal; min-height: 44px; }
@keyframes fbIn { from { opacity: 0; transform: translateY(6px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes fbBob { from { transform: translateX(-2px); } to { transform: translateX(2px); } }

/* ---- dialogue ---- */
#fb-dialog { left: 150px; right: 150px; bottom: 26px; height: 168px; padding: 18px 26px 18px 190px; font-size: 21px; line-height: 1.45; animation: fbIn .2s ease-out; }
#fb-dialog.noportrait { padding-left: 30px; }
#fb-dialog .pt { position: absolute; left: -18px; bottom: -6px; width: 192px; height: 192px; image-rendering: pixelated;
  filter: drop-shadow(0 6px 10px rgba(0,0,0,.6)); animation: fbPt .25s ease-out; }
@keyframes fbPt { from { transform: translateY(14px); opacity: 0; } to { transform: none; opacity: 1; } }
#fb-dialog .name { position: absolute; left: 186px; top: -20px; padding: 3px 18px; font-variant: small-caps; letter-spacing: .1em; font-size: 19px;
  background: linear-gradient(180deg, #7a1d1d, #5a1212); color: #ffe7b0; border: 2px solid #e2c178; border-radius: 4px; box-shadow: 0 4px 10px rgba(0,0,0,.5); }
#fb-dialog.noportrait .name { left: 24px; }
#fb-dialog .next { position: absolute; right: 18px; bottom: 10px; color: #8b1a1a; animation: fbBob .6s ease-in-out infinite alternate; }
#fb-dialog.narr { background: rgba(10,8,16,.78); color: #eadfc5; border-color: rgba(184,146,74,.5); text-align: center; font-style: italic; padding: 30px 60px; }
#fb-dialog.narr .next { color: #e2c178; }

/* ---- HUD ---- */
#fb-hud { position: absolute; inset: 0; transition: opacity .4s; }
#fb-hud.off { opacity: 0; }
.fb-party { position: absolute; left: 18px; top: 16px; display: flex; flex-direction: column; gap: 6px; }
.fb-pm { display: grid; grid-template-columns: 40px 150px; grid-template-rows: auto auto auto; column-gap: 8px; padding: 5px 10px 6px 6px;
  background: linear-gradient(90deg, rgba(16,12,22,.8), rgba(16,12,22,0)); border-left: 2px solid #b8924a; }
.fb-pm img { grid-row: 1 / 4; width: 40px; height: 40px; image-rendering: pixelated; border-radius: 4px; border: 1px solid #b8924a; background: #2a2030; }
.fb-pm .n { font-size: 14px; font-variant: small-caps; letter-spacing: .06em; display: flex; justify-content: space-between; }
.fb-bar { height: 6px; background: rgba(0,0,0,.55); border-radius: 3px; overflow: hidden; margin-top: 2px; border: 1px solid rgba(0,0,0,.6); }
.fb-bar > i { display: block; height: 100%; transition: width .35s ease-out; }
.fb-bar.hp > i { background: linear-gradient(90deg, #4f9a3c, #9fe06a); }
.fb-bar.hp.low > i { background: linear-gradient(90deg, #a52a1c, #f07048); }
.fb-bar.mp > i { background: linear-gradient(90deg, #2d5fb0, #79b9ff); }
.fb-bar.atb > i { background: linear-gradient(90deg, #a88228, #ffe08a); }
.fb-bar.atb.full > i { background: linear-gradient(90deg, #fff1b8, #ffd34a); box-shadow: 0 0 8px #ffd34a; }
.fb-clock { position: absolute; right: 18px; top: 14px; text-align: right; }
.fb-clock .t { font-size: 28px; letter-spacing: .06em; text-shadow: 0 2px 4px #000; }
.fb-clock .t .ph { font-size: 15px; color: #e2c178; margin-left: 8px; font-variant: small-caps; }
.fb-clock .w { font-size: 14px; color: #d9c9a6; text-shadow: 0 1px 2px #000; }
.fb-dial { display: inline-block; width: 46px; height: 46px; border-radius: 50%; border: 2px solid #b8924a; vertical-align: middle; margin-left: 10px;
  background: conic-gradient(from 180deg, #10142a 0 25%, #f3b25a 25% 30%, #8cc8ff 30% 70%, #f39a5a 70% 75%, #10142a 75%); position: relative; box-shadow: 0 2px 8px #000; }
.fb-dial i { position: absolute; left: 50%; top: 4px; width: 2px; height: 19px; background: #fff; transform-origin: 50% 19px; margin-left: -1px; box-shadow: 0 0 3px #000; }
.fb-quest { position: absolute; right: 18px; top: 96px; width: 300px; text-align: right; font-size: 15px; text-shadow: 0 1px 3px #000; }
.fb-quest .q { font-variant: small-caps; color: #e9c97f; letter-spacing: .06em; font-size: 16px; }
.fb-quest .s { color: #eadfc5; }
.fb-quest .d { color: #b8a888; font-size: 13px; }
.fb-gold { position: absolute; right: 18px; bottom: 16px; font-size: 18px; color: #ffd77a; text-shadow: 0 1px 3px #000; }
.fb-prompt { position: absolute; left: 50%; bottom: 120px; transform: translateX(-50%); padding: 6px 18px; font-size: 17px; white-space: nowrap;
  background: rgba(16,12,22,.82); border: 1px solid #b8924a; border-radius: 20px; animation: fbIn .2s ease-out; }
.fb-prompt b { color: #ffd77a; }
.fb-compass { position: absolute; left: 50%; top: 14px; transform: translateX(-50%); width: 360px; height: 26px; overflow: hidden;
  border-bottom: 1px solid rgba(226,193,120,.5); background: linear-gradient(90deg, transparent, rgba(16,12,22,.6), transparent); }
.fb-compass i { position: absolute; top: 2px; font-style: normal; font-size: 15px; color: #ffd77a; transform: translateX(-50%); text-shadow: 0 1px 2px #000; }
.fb-region { position: absolute; left: 18px; bottom: 16px; font-size: 15px; font-variant: small-caps; letter-spacing: .1em; color: #e2c178; text-shadow: 0 1px 3px #000; }
.fb-keys { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); font-size: 13px; color: #cdbf9f; text-shadow: 0 1px 2px #000; white-space: nowrap; }

/* ---- banners / toasts / popups ---- */
#fb-banner { position: absolute; left: 0; right: 0; top: 210px; text-align: center; pointer-events: none; }
#fb-banner .b1 { display: inline-block; font-size: 46px; font-variant: small-caps; letter-spacing: .18em; color: #f6e2a8; padding: 4px 70px;
  text-shadow: 0 3px 10px #000, 0 0 30px rgba(255,200,100,.35);
  background: radial-gradient(ellipse at center, rgba(10,8,16,.7), rgba(10,8,16,0) 70%); }
#fb-banner .b2 { font-size: 20px; color: #e2c178; letter-spacing: .3em; margin-top: 2px; text-shadow: 0 2px 6px #000; }
#fb-banner .rule { width: 420px; height: 12px; margin: 4px auto; background: radial-gradient(circle, #e2c178 2px, transparent 3px) center/12px 12px repeat-x;
  -webkit-mask: linear-gradient(90deg, transparent, #000 30%, #000 70%, transparent); mask: linear-gradient(90deg, transparent, #000 30%, #000 70%, transparent); }
#fb-banner.show { animation: fbBanner 4.2s ease-in-out forwards; }
@keyframes fbBanner { 0% { opacity: 0; transform: translateY(10px); letter-spacing: .3em; } 15% { opacity: 1; transform: none; } 80% { opacity: 1; } 100% { opacity: 0; } }
#fb-toasts { position: absolute; left: 18px; top: 250px; display: flex; flex-direction: column; gap: 6px; }
.fb-toast { padding: 6px 16px 6px 12px; font-size: 16px; background: linear-gradient(90deg, rgba(16,12,22,.88), rgba(16,12,22,.0)); border-left: 3px solid #e2c178;
  animation: fbToast 3.2s ease-in-out forwards; text-shadow: 0 1px 2px #000; }
@keyframes fbToast { 0% { opacity: 0; transform: translateX(-20px); } 10% { opacity: 1; transform: none; } 85% { opacity: 1; } 100% { opacity: 0; } }
#fb-popups { position: absolute; inset: 0; }
.fb-pop { position: absolute; transform: translate(-50%, -50%); font-size: 30px; font-weight: bold; color: #fff; white-space: nowrap;
  text-shadow: 0 0 2px #000, 2px 2px 0 #000, -2px 2px 0 #000, 2px -2px 0 #000, -2px -2px 0 #000; animation: fbPop 1.1s ease-out forwards; }
.fb-pop.heal { color: #9fff8a; } .fb-pop.crit { color: #ffd34a; font-size: 40px; } .fb-pop.weak { color: #ff9a4a; } .fb-pop.mp { color: #8ac8ff; }
.fb-pop.miss { color: #ccc; font-size: 22px; } .fb-pop.info { color: #ffe7b0; font-size: 20px; } .fb-pop.break { color: #ff5a3a; font-size: 34px; letter-spacing: .1em; }
.fb-pop.perfect { color: #fff1a8; font-size: 24px; font-variant: small-caps; letter-spacing: .1em; } .fb-pop.good { color: #cfe8ff; font-size: 20px; font-variant: small-caps; }
@keyframes fbPop { 0% { opacity: 0; transform: translate(-50%, -30%) scale(1.6); } 12% { opacity: 1; transform: translate(-50%, -60%) scale(1); }
  70% { opacity: 1; transform: translate(-50%, -110%); } 100% { opacity: 0; transform: translate(-50%, -140%); } }

/* ---- full screen ---- */
#fb-fade { position: absolute; inset: 0; background: #000; opacity: 0; pointer-events: none; }
#fb-flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; mix-blend-mode: screen; }
#fb-letterbox::before, #fb-letterbox::after { content: ''; position: absolute; left: 0; right: 0; height: 0; background: #000; transition: height .6s ease-in-out; }
#fb-letterbox::before { top: 0; } #fb-letterbox::after { bottom: 0; }
#fb-letterbox.on::before, #fb-letterbox.on::after { height: 64px; }
#fb-letterbox { position: absolute; inset: 0; pointer-events: none; }

/* ---- title ---- */
#fb-title { position: absolute; inset: 0; pointer-events: auto; text-align: center;
  background: radial-gradient(ellipse at 50% 40%, rgba(10,8,20,0) 30%, rgba(10,8,20,.75) 100%); }
#fb-title .logo { margin-top: 110px; font-size: 76px; font-variant: small-caps; letter-spacing: .14em; color: #f6e2a8;
  text-shadow: 0 4px 18px #000, 0 0 40px rgba(140,190,255,.45); animation: fbGlow 4s ease-in-out infinite alternate; }
#fb-title .the { font-size: 26px; letter-spacing: .6em; color: #cfe1ff; text-shadow: 0 2px 8px #000; margin-top: 70px; }
#fb-title .sub { font-size: 17px; color: #e2c178; letter-spacing: .3em; margin-top: 8px; text-shadow: 0 2px 6px #000; }
#fb-title .press { position: absolute; left: 0; right: 0; bottom: 70px; font-size: 18px; letter-spacing: .3em; color: #f3e7c9; animation: fbBlink 1.6s ease-in-out infinite; }
#fb-title .foot { position: absolute; right: 16px; bottom: 10px; font-size: 12px; color: #9c8e70; }
@keyframes fbGlow { from { text-shadow: 0 4px 18px #000, 0 0 30px rgba(140,190,255,.3); } to { text-shadow: 0 4px 18px #000, 0 0 60px rgba(160,210,255,.7); } }
@keyframes fbBlink { 0%,100% { opacity: .35; } 50% { opacity: 1; } }

/* ---- menu screens ---- */
.fb-screen { position: absolute; inset: 0; pointer-events: auto; background: radial-gradient(ellipse at center, rgba(10,8,16,.55), rgba(10,8,16,.88)); animation: fbFade .25s; }
@keyframes fbFade { from { opacity: 0; } to { opacity: 1; } }
.fb-card { padding: 14px 18px; font-size: 16px; line-height: 1.5; }
.fb-card h3 { margin: 0 0 6px; font-variant: small-caps; letter-spacing: .1em; color: #8b1a1a; font-size: 22px; }
.fb-card .st { display: grid; grid-template-columns: 90px 60px 90px 60px; gap: 2px 10px; font-size: 15px; }
.fb-card .st b { font-weight: normal; color: #6b4a22; }
.fb-tree { position: relative; }
.fb-node { position: absolute; width: 62px; height: 62px; margin: -31px; border-radius: 50%; border: 2px solid #6b4a22; background: radial-gradient(#3a2a1a, #1a120a);
  display: flex; align-items: center; justify-content: center; font-size: 11px; text-align: center; color: #cdbf9f; line-height: 1.05; padding: 4px; }
.fb-node.learned { border-color: #ffd77a; background: radial-gradient(#8a6a2a, #3a2a10); color: #fff4d6; box-shadow: 0 0 14px rgba(255,215,122,.6); }
.fb-node.available { border-color: #e2c178; border-style: dashed; color: #f3e7c9; }
.fb-node.sel { outline: 3px solid #fff; outline-offset: 3px; }
.fb-tree svg { position: absolute; inset: 0; }

/* ---- battle ---- */
#fb-battle { position: absolute; inset: 0; }
.fb-bparty { position: absolute; right: 18px; bottom: 18px; width: 470px; padding: 8px 12px; }
.fb-brow { display: grid; grid-template-columns: 110px 1fr 1fr 96px; gap: 10px; align-items: center; padding: 4px 6px; font-size: 16px; border-radius: 4px; }
.fb-brow.ready { background: linear-gradient(90deg, rgba(255,215,122,.25), transparent); }
.fb-brow.down { color: #a33; }
.fb-brow .v { font-size: 13px; text-align: right; }
.fb-momentum { position: absolute; right: 30px; bottom: 196px; width: 260px; font-size: 13px; text-align: right; color: #ffd77a; letter-spacing: .1em; font-variant: small-caps; }
.fb-momentum .fb-bar { height: 9px; }
.fb-momentum .fb-bar > i { background: linear-gradient(90deg, #8b1a1a, #ff7a3a, #ffe08a); }
.fb-momentum.full .fb-bar > i { box-shadow: 0 0 12px #ffb84a; animation: fbPulse .6s infinite alternate; }
@keyframes fbPulse { from { filter: brightness(1); } to { filter: brightness(1.5); } }
.fb-enemies { position: absolute; left: 18px; bottom: 18px; width: 340px; padding: 8px 12px; font-size: 16px; }
.fb-erow { display: flex; justify-content: space-between; padding: 2px 4px; }
.fb-erow .sh { color: #8ac8ff; letter-spacing: -1px; }
.fb-erow.broken .sh { color: #ff5a3a; }
.fb-etag { position: absolute; transform: translate(-50%, -100%); text-align: center; font-size: 13px; white-space: nowrap; text-shadow: 0 1px 2px #000; }
.fb-etag .fb-bar { width: 90px; height: 5px; margin: 2px auto 0; }
.fb-etag .shd { font-size: 12px; color: #8ac8ff; letter-spacing: 1px; }
.fb-etag .wk { font-size: 11px; color: #ffb86a; }
.fb-etag.sel .nm { color: #ffd77a; }
.fb-etag .charge { color: #ff6a4a; font-variant: small-caps; animation: fbPulse .4s infinite alternate; }
.fb-cue { position: absolute; width: 120px; height: 120px; margin: -60px; border-radius: 50%; border: 3px solid rgba(255,255,255,.9); pointer-events: none;
  box-shadow: 0 0 12px rgba(255,220,140,.8); }
.fb-cue.inner { border-color: #ffd34a; box-shadow: 0 0 18px #ffd34a, inset 0 0 12px #ffd34a; width: 46px; height: 46px; margin: -23px; }
.fb-cue.block { border-color: #8ac8ff; box-shadow: 0 0 14px #8ac8ff; }
.fb-cue.inner.block { border-color: #bfe0ff; }
.fb-actname { position: absolute; left: 50%; top: 70px; transform: translateX(-50%); padding: 6px 40px; font-size: 22px; font-variant: small-caps; letter-spacing: .14em;
  background: linear-gradient(90deg, transparent, rgba(16,12,22,.85), transparent); color: #ffe7b0; text-shadow: 0 2px 4px #000; white-space: nowrap; animation: fbIn .15s; }
.fb-actname.enemy { color: #ffb0a0; }
.fb-actname.dual { color: #fff1a8; font-size: 28px; text-shadow: 0 0 16px #ff9a3a, 0 2px 4px #000; }
.fb-help { position: absolute; left: 50%; top: 116px; transform: translateX(-50%); font-size: 14px; color: #e2c178; text-shadow: 0 1px 2px #000; white-space: nowrap; }
.fb-result { position: absolute; left: 50%; top: 120px; transform: translateX(-50%); width: 520px; padding: 16px 24px; font-size: 18px; text-align: center; }
.fb-result h2 { margin: 0 0 8px; font-variant: small-caps; letter-spacing: .2em; color: #ffd77a; font-size: 34px; }

/* ---- credits ---- */
#fb-credits { position: absolute; inset: 0; background: rgba(0,0,0,.85); overflow: hidden; }
#fb-credits .roll { position: absolute; left: 0; right: 0; top: 100%; text-align: center; font-size: 20px; line-height: 1.8; animation: fbRoll 50s linear forwards; }
#fb-credits h1 { font-size: 48px; font-variant: small-caps; letter-spacing: .14em; color: #f6e2a8; }
#fb-credits h2 { font-size: 18px; color: #e2c178; letter-spacing: .3em; font-variant: small-caps; margin: 40px 0 6px; }
@keyframes fbRoll { to { transform: translateY(-100%) translateY(-760px); } }
`;
