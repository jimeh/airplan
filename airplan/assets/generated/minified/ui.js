(() => {
  var kt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.122.392a1.75 1.75 0 0 1 1.756 0l5.003 2.902c.83.481.83 1.68 0 2.162L8.878 8.358a1.75 1.75 0 0 1-1.756 0L2.119 5.456a1.251 1.251 0 0 1 0-2.162ZM8.125 1.69a.248.248 0 0 0-.25 0l-4.63 2.685 4.63 2.685a.248.248 0 0 0 .25 0l4.63-2.685ZM1.601 7.789a.75.75 0 0 1 1.025-.273l5.249 3.044a.248.248 0 0 0 .25 0l5.249-3.044a.75.75 0 0 1 .752 1.298l-5.248 3.044a1.75 1.75 0 0 1-1.756 0L1.874 8.814A.75.75 0 0 1 1.6 7.789Zm0 3.5a.75.75 0 0 1 1.025-.273l5.249 3.044a.248.248 0 0 0 .25 0l5.249-3.044a.75.75 0 0 1 .752 1.298l-5.248 3.044a1.75 1.75 0 0 1-1.756 0l-5.248-3.044a.75.75 0 0 1-.273-1.025Z"/></svg>';
  var _t = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>', Zt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M4 8H2.5a1 1 0 0 0-1 1v5.25a.75.75 0 0 1-1.5 0V9a2.5 2.5 0 0 1 2.5-2.5H4V5.133a1.75 1.75 0 0 1 1.533-1.737l2.831-.353.76-.913c.332-.4.825-.63 1.344-.63h.782c.966 0 1.75.784 1.75 1.75V4h2.25a.75.75 0 0 1 0 1.5H13v4h2.25a.75.75 0 0 1 0 1.5H13v.75a1.75 1.75 0 0 1-1.75 1.75h-.782c-.519 0-1.012-.23-1.344-.63l-.761-.912-2.83-.354A1.75 1.75 0 0 1 4 9.867Zm6.276-4.91-.95 1.14a.753.753 0 0 1-.483.265l-3.124.39a.25.25 0 0 0-.219.248v4.734c0 .126.094.233.219.249l3.124.39a.752.752 0 0 1 .483.264l.95 1.14a.25.25 0 0 0 .192.09h.782a.25.25 0 0 0 .25-.25v-8.5a.25.25 0 0 0-.25-.25h-.782a.25.25 0 0 0-.192.09Z"/></svg>', Nt = '<svg class="icon icon-check" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>', Bt = '<svg class="icon icon-copy" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"/><path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"/></svg>', Ee = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M11 1.75V3h2.25a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1 0-1.5H5V1.75C5 .784 5.784 0 6.75 0h2.5C10.216 0 11 .784 11 1.75ZM4.496 6.675l.66 6.6a.25.25 0 0 0 .249.225h5.19a.25.25 0 0 0 .249-.225l.66-6.6a.75.75 0 0 1 1.492.149l-.66 6.6A1.748 1.748 0 0 1 10.595 15h-5.19a1.75 1.75 0 0 1-1.741-1.575l-.66-6.6a.75.75 0 1 1 1.492-.15ZM6.5 1.75V3h3V1.75a.25.25 0 0 0-.25-.25h-2.5a.25.25 0 0 0-.25.25Z"/></svg>';
  var Be = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/><path d="M7.25 7.689V2a.75.75 0 0 1 1.5 0v5.689l1.97-1.969a.749.749 0 1 1 1.06 1.06l-3.25 3.25a.749.749 0 0 1-1.06 0L4.22 6.78a.749.749 0 1 1 1.06-1.06l1.97 1.969Z"/></svg>', $t = '<svg class="icon icon-x" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>', Ot = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2 1.75C2 .784 2.784 0 3.75 0h6.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Zm6.75.062V4.25c0 .138.112.25.25.25h2.688l-.011-.013-2.914-2.914-.013-.011Z"/></svg>', $e = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"/></svg>', xt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M10.5 0a5.499 5.499 0 1 1-1.288 10.848l-.932.932a.749.749 0 0 1-.53.22H7v.75a.749.749 0 0 1-.22.53l-.5.5a.749.749 0 0 1-.53.22H5v.75a.749.749 0 0 1-.22.53l-.5.5a.749.749 0 0 1-.53.22h-2A1.75 1.75 0 0 1 0 14.25v-2c0-.199.079-.389.22-.53l4.932-4.932A5.5 5.5 0 0 1 10.5 0Zm-4 5.5c-.001.431.069.86.205 1.269a.75.75 0 0 1-.181.768L1.5 12.56v1.69c0 .138.112.25.25.25h1.69l.06-.06v-1.19a.75.75 0 0 1 .75-.75h1.19l.06-.06v-1.19a.75.75 0 0 1 .75-.75h1.19l1.023-1.025a.75.75 0 0 1 .768-.18A4 4 0 1 0 6.5 5.5ZM11 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"/></svg>', he = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1Z"/></svg>';
  var jt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.75 2a.75.75 0 0 1 .75.75V7h4.25a.75.75 0 0 1 0 1.5H8.5v4.25a.75.75 0 0 1-1.5 0V8.5H2.75a.75.75 0 0 1 0-1.5H7V2.75A.75.75 0 0 1 7.75 2Z"/></svg>', Ft = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M4 4a4 4 0 0 1 8 0v2h.25c.966 0 1.75.784 1.75 1.75v5.5A1.75 1.75 0 0 1 12.25 15h-8.5A1.75 1.75 0 0 1 2 13.25v-5.5C2 6.784 2.784 6 3.75 6H4Zm8.25 3.5h-8.5a.25.25 0 0 0-.25.25v5.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-5.5a.25.25 0 0 0-.25-.25ZM10.5 6V4a2.5 2.5 0 1 0-5 0v2Z"/></svg>';
  var wt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M10.68 11.74a6 6 0 0 1-7.922-8.982 6 6 0 0 1 8.982 7.922l3.04 3.04a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215ZM11.5 7a4.499 4.499 0 1 0-8.997 0A4.499 4.499 0 0 0 11.5 7Z"/></svg>';
  var ot = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.467.133a1.748 1.748 0 0 1 1.066 0l5.25 1.68A1.75 1.75 0 0 1 15 3.48V7c0 1.566-.32 3.182-1.303 4.682-.983 1.498-2.585 2.813-5.032 3.855a1.697 1.697 0 0 1-1.33 0c-2.447-1.042-4.049-2.357-5.032-3.855C1.32 10.182 1 8.566 1 7V3.48a1.75 1.75 0 0 1 1.217-1.667Zm.61 1.429a.25.25 0 0 0-.153 0l-5.25 1.68a.25.25 0 0 0-.174.238V7c0 1.358.275 2.666 1.057 3.86.784 1.194 2.121 2.34 4.366 3.297a.196.196 0 0 0 .154 0c2.245-.956 3.582-2.104 4.366-3.298C13.225 9.666 13.5 8.36 13.5 7V3.48a.251.251 0 0 0-.174-.237l-5.25-1.68ZM8.75 4.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 1.5 0ZM9 10.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"/></svg>', Ht = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2 2.75C2 1.784 2.784 1 3.75 1h2.5a.75.75 0 0 1 0 1.5h-2.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h2.5a.75.75 0 0 1 0 1.5h-2.5A1.75 1.75 0 0 1 2 13.25Zm10.44 4.5-1.97-1.97a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l1.97-1.97H6.75a.75.75 0 0 1 0-1.5Z"/></svg>';
  var rt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M1.705 8.005a.75.75 0 0 1 .834.656 5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.487 5.487 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 0 8 2.5Z"/></svg>', Kt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 2.75C0 1.784.784 1 1.75 1h12.5c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0 1 14.25 15H1.75A1.75 1.75 0 0 1 0 13.25Zm1.75-.25a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V2.75a.25.25 0 0 0-.25-.25ZM7.25 8a.749.749 0 0 1-.22.53l-2.25 2.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734L5.44 8 3.72 6.28a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215l2.25 2.25c.141.14.22.331.22.53Zm1.5 1.5h3a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1 0-1.5Z"/></svg>', qt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M9.598 1.591a.749.749 0 0 1 .785-.175 7.001 7.001 0 1 1-8.967 8.967.75.75 0 0 1 .961-.96 5.5 5.5 0 0 0 7.046-7.046.75.75 0 0 1 .175-.786Zm1.616 1.945a7 7 0 0 1-7.678 7.678 5.499 5.499 0 1 0 7.678-7.678Z"/></svg>', Vt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M8 12a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm0-1.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm5.657-8.157a.75.75 0 0 1 0 1.061l-1.061 1.06a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l1.06-1.06a.75.75 0 0 1 1.06 0Zm-9.193 9.193a.75.75 0 0 1 0 1.06l-1.06 1.061a.75.75 0 1 1-1.061-1.06l1.06-1.061a.75.75 0 0 1 1.061 0ZM8 0a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0V.75A.75.75 0 0 1 8 0ZM3 8a.75.75 0 0 1-.75.75H.75a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 3 8Zm13 0a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 16 8Zm-8 5a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 8 13Zm3.536-1.464a.75.75 0 0 1 1.06 0l1.061 1.06a.75.75 0 0 1-1.06 1.061l-1.061-1.06a.75.75 0 0 1 0-1.061ZM2.343 2.343a.75.75 0 0 1 1.061 0l1.06 1.061a.751.751 0 0 1-.018 1.042.751.751 0 0 1-1.042.018l-1.06-1.06a.75.75 0 0 1 0-1.06Z"/></svg>';
  var zt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M14.25 1c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0 1 14.25 12h-3.727c.099 1.041.52 1.872 1.292 2.757A.752.752 0 0 1 11.25 16h-6.5a.75.75 0 0 1-.565-1.243c.772-.885 1.192-1.716 1.292-2.757H1.75A1.75 1.75 0 0 1 0 10.25v-7.5C0 1.784.784 1 1.75 1ZM1.75 2.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25ZM9.018 12H6.982a5.72 5.72 0 0 1-.765 2.5h3.566a5.72 5.72 0 0 1-.765-2.5Z"/></svg>';
  var Jt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M5.5 4v2h7A1.5 1.5 0 0 1 14 7.5v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-6A1.5 1.5 0 0 1 3.499 6H4V4a4 4 0 0 1 7.371-2.154.75.75 0 0 1-1.264.808A2.5 2.5 0 0 0 5.5 4Zm-2 3.5v6h9v-6h-9Z"/></svg>', Ae = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/><path d="M11.78 4.72a.749.749 0 1 1-1.06 1.06L8.75 3.811V9.5a.75.75 0 0 1-1.5 0V3.811L5.28 5.78a.749.749 0 1 1-1.06-1.06l3.25-3.25a.749.749 0 0 1 1.06 0l3.25 3.25Z"/></svg>', N = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"/></svg>';

  var $n = /^[a-z2-7]{26}$/;
  function On(t) {
    return t !== void 0 && Number.isInteger(t) && t >= 1 && t <= 7;
  }
  function Gt(t) {
    let a = t.split("/");
    for (let c = a.length - 1;c >= 0; c -= 1)
      if ($n.test(a[c]))
        return `${a.slice(0, c + 1).join("/")}/`;
    return "";
  }
  function jn(t) {
    let a = Gt(t);
    if (!a)
      return "";
    let c = a.slice(0, -1), i = c.lastIndexOf("/");
    return i >= 0 ? c.slice(i + 1) : c;
  }
  function Yt(t) {
    if (t.marker_key)
      return t.marker_key;
    let a = Gt(t.key);
    if (!a)
      return "";
    if (t.kind === "collection")
      return `${a}.airplan-collection.json`;
    return `${a}.airplan.json`;
  }
  function Oe(t) {
    let a = Yt(t);
    if (t.bucket && a && (t.type !== "upload" || On(t.marker_version)))
      return `managed\x00${t.bucket}\x00${a}`;
    return `legacy\x00${t.key}`;
  }
  function it(t) {
    return JSON.stringify([t.profile ?? "", t.bucket ?? "", t.revision_chain_id ?? ""]);
  }
  function Wt(t) {
    return Boolean(t.revision_chain_id) && (t.revision ?? 0) > 0 && (t.latest_revision ?? 0) >= (t.revision ?? 0);
  }
  function Ct(t) {
    return Boolean(t) && t !== "0001-01-01T00:00:00Z";
  }
  function Fn(t) {
    delete t.protected, delete t.protected_at, delete t.protect_reason;
  }
  function Xt(t) {
    let a = new Map, c = new Map, i = new Map;
    for (let _ = 0;_ < t.length; _ += 1) {
      let x = t[_];
      switch (x.type) {
        case "upload":
        case "upgrade":
        case "link": {
          let y = it(x);
          if ((x.revision ?? 0) > 0 && i.get(y)?.has(x.revision))
            continue;
          let T = { ...x };
          if (Fn(T), (T.type === "upgrade" || T.type === "link") && Ct(T.created_at))
            T.time = T.created_at;
          let xe = Oe(T), de = _;
          if (T.type === "upgrade" || T.type === "link") {
            let we = a.get(xe);
            if (we)
              de = we.order;
          }
          a.set(xe, { record: T, order: de });
          break;
        }
        case "delete": {
          if (x.revision_chain_id && (x.revision ?? 0) > 0) {
            let y = it(x), T = i.get(y);
            if (!T)
              T = new Set, i.set(y, T);
            T.add(x.revision);
          }
          if (x.marker_key && x.bucket) {
            let y = Oe(x);
            a.delete(y), c.delete(y);
            break;
          }
          for (let [y, T] of a.entries())
            if (T.record.key === x.key)
              a.delete(y), c.delete(y);
          break;
        }
        case "protect": {
          c.set(Oe(x), {
            at: x.time,
            reason: x.protect_reason ?? ""
          });
          break;
        }
        case "unprotect": {
          c.delete(Oe(x));
          break;
        }
      }
    }
    let u = Array.from(a.values()).sort((_, x) => _.order - x.order), f = new Map;
    for (let _ of u)
      if (Wt(_.record)) {
        let x = it(_.record), y = _.record.latest_revision ?? 0;
        if (y > (f.get(x) ?? 0))
          f.set(x, y);
      }
    for (let [_, x] of f.entries()) {
      let y = x, T = i.get(_);
      while (y > 0 && T?.has(y))
        y -= 1;
      f.set(_, y);
    }
    let E = [];
    for (let _ of u) {
      let x = { ..._.record };
      if (Wt(x)) {
        let T = f.get(it(x)) ?? 0;
        if (T > 0)
          x.latest_revision = T;
        else
          delete x.latest_revision;
      }
      let y = c.get(Oe(x));
      if (y) {
        if (x.protected = !0, Ct(y.at))
          x.protected_at = y.at;
        if (y.reason)
          x.protect_reason = y.reason;
      }
      E.push(x);
    }
    return E;
  }
  function je(t, a) {
    if (t) {
      let c = t.lastIndexOf("/");
      if (c > 0)
        return t.slice(0, c);
    }
    return a;
  }
  function Mt(t) {
    let a = t.replace(/\/+$/, ""), c = a.lastIndexOf("/");
    return c >= 0 ? a.slice(c + 1) : a;
  }
  function Qt(t) {
    let a = Yt(t), c = jn(a || t.key) || t.key, i = je(a, t.url || t.key), u = t.kind ?? (t.marker_version === void 0 || t.marker_version === 0 ? "document" : void 0), f = u === "collection" ? "" : t.slug ?? "", E = t.title || f || Mt(t.key) || c;
    return {
      source: "manifest",
      id: c,
      kind: u,
      title: E,
      slug: f,
      key: t.key,
      markerKey: a,
      url: t.url ?? "",
      target: i || t.url || t.key,
      bytes: t.total_bytes ?? t.bytes ?? 0,
      objects: t.objects,
      time: t.time,
      protected: Boolean(t.protected),
      protectReason: t.protect_reason,
      conflict: !1,
      format: t.format,
      revisionChainID: t.revision_chain_id,
      revision: t.revision,
      latestRevision: t.latest_revision,
      manifestRecord: t
    };
  }
  function en(t) {
    let a = t.key ?? "", c = t.slug ?? "", i = c || (a ? Mt(a) : "") || t.id, u = je(t.marker_key, t.url || a || t.id);
    return {
      source: "storage",
      id: t.id,
      kind: t.kind,
      title: i,
      slug: c,
      key: a,
      markerKey: t.marker_key,
      url: t.url ?? "",
      target: u,
      bytes: t.bytes,
      objects: t.objects,
      time: t.last_modified,
      protected: t.protected,
      conflict: t.conflict,
      remoteUpload: t
    };
  }
  function tn(t, a) {
    let c = (a.query ?? "").trim().toLowerCase(), i = a.kind ?? "all", u = Boolean(a.protectedOnly);
    return t.filter((f) => {
      if (i !== "all" && f.kind !== i)
        return !1;
      if (u && !f.protected)
        return !1;
      if (!c)
        return !0;
      return [f.title, f.slug, f.key, f.url, f.id, f.markerKey].join(`
`).toLowerCase().includes(c);
    });
  }
  function st(t, a) {
    let c = Date.parse(t), i = Date.parse(a), u = Number.isFinite(c), f = Number.isFinite(i);
    if (u && f && c !== i)
      return i - c;
    if (u !== f)
      return u ? -1 : 1;
    return a.localeCompare(t);
  }
  function nn(t, a) {
    let c = [...t];
    return c.sort((i, u) => {
      switch (a) {
        case "newest": {
          let f = st(i.time, u.time);
          return f !== 0 ? f : i.markerKey.localeCompare(u.markerKey);
        }
        case "oldest": {
          let f = st(u.time, i.time);
          return f !== 0 ? f : i.markerKey.localeCompare(u.markerKey);
        }
        case "size": {
          if (u.bytes !== i.bytes)
            return u.bytes - i.bytes;
          return st(i.time, u.time);
        }
        case "title": {
          let f = i.title.localeCompare(u.title, void 0, { sensitivity: "base" });
          return f !== 0 ? f : st(i.time, u.time);
        }
      }
    }), c;
  }
  function A(t) {
    if (t === void 0 || t === null || !Number.isFinite(t) || t < 0)
      return "—";
    if (t === 0)
      return "0 B";
    let a = ["B", "KiB", "MiB", "GiB", "TiB"], c = t, i = 0;
    while (c >= 1024 && i < a.length - 1)
      c /= 1024, i += 1;
    if (i === 0)
      return `${Math.round(c)} B`;
    return `${c >= 100 ? c.toFixed(0) : c >= 10 ? c.toFixed(1) : c.toFixed(2)} ${a[i]}`;
  }
  function ye(t) {
    if (!Ct(t))
      return "—";
    let a = Date.parse(t);
    if (!Number.isFinite(a))
      return t;
    let c = new Date(a), i = (u) => String(u).padStart(2, "0");
    return `${c.getUTCFullYear()}-${i(c.getUTCMonth() + 1)}-${i(c.getUTCDate())} ${i(c.getUTCHours())}:${i(c.getUTCMinutes())} UTC`;
  }
  function ce(t) {
    if (!t)
      return null;
    try {
      let a = new URL(t);
      if (a.protocol !== "http:" && a.protocol !== "https:")
        return null;
      return a.href;
    } catch {
      return null;
    }
  }
  function X(t, a = "airplan-download") {
    if (!t)
      return a;
    let i = Array.from(t).filter((f) => {
      let E = f.codePointAt(0) ?? 0;
      return E >= 32 && E !== 127;
    }).join("").split(/[/\\]+/).filter(Boolean), u = i[i.length - 1] ?? "";
    if (!u || u === "." || u === "..")
      return a;
    return u;
  }
  function Hn(t) {
    if (!t)
      return null;
    let a = t.match(/;\s*filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\r\n]+)/);
    if (a)
      try {
        return decodeURIComponent(a[1].trim().replace(/^"(.*)"$/, "$1"));
      } catch {}
    let c = t.match(/;\s*filename\s*=\s*"((?:\\.|[^"\\])*)"/);
    if (c)
      return c[1].replace(/\\(.)/g, "$1");
    let i = t.match(/;\s*filename\s*=\s*([^;\r\n]+)/);
    if (i)
      return i[1].trim();
    return null;
  }
  function an(t) {
    let a = t.replace(/\/+$/, "");
    return [
      "[profiles.server]",
      'backend = "airplan"',
      `api_url = ${JSON.stringify(a)}`,
      'api_token = "<YOUR_API_TOKEN>"'
    ].join(`
`);
  }
  function Rt(t) {
    return `${t.replace(/\/+$/, "")}/mcp`;
  }
  function on(t) {
    return JSON.stringify({
      mcpServers: {
        airplan: {
          type: "http",
          url: Rt(t),
          headers: {
            Authorization: "Bearer <YOUR_API_TOKEN>"
          }
        }
      }
    }, null, 2);
  }

  class ke extends Error {
    status;
    problem;
    constructor(t, a, c) {
      super(t);
      this.name = "AirplanAPIError", this.status = a, this.problem = c;
    }
  }
  function F(t) {
    if (t instanceof ke) {
      if (t.problem) {
        let a = [];
        if (t.problem.title)
          a.push(t.problem.title);
        if (t.problem.detail)
          a.push(t.problem.detail);
        if (t.problem.protect_reason)
          a.push(`Reason: ${t.problem.protect_reason}`);
        if (a.length > 0)
          return a.join(" — ");
        return `${t.problem.code} (HTTP ${t.status})`;
      }
      return t.message;
    }
    if (t instanceof Error)
      return t.message;
    return "Request failed";
  }
  function Kn(t) {
    if (!t || typeof t !== "object")
      return !1;
    let a = t;
    return typeof a.code === "string" && typeof a.title === "string" && typeof a.status === "number";
  }

  class Lt {
    token = null;
    baseUrl;
    fetchImpl;
    onUnauthorized;
    constructor(t = {}) {
      this.baseUrl = (t.baseUrl ?? "").replace(/\/+$/, ""), this.fetchImpl = t.fetchImpl ?? ((a, c) => globalThis.fetch(a, c)), this.onUnauthorized = t.onUnauthorized;
    }
    setToken(t) {
      let a = t?.trim() ?? "";
      this.token = a.length > 0 ? a : null;
    }
    clearToken() {
      this.token = null;
    }
    hasToken() {
      return this.token !== null;
    }
    async request(t, a = {}, c = "application/json, application/problem+json", i = !0) {
      let u = new Headers(a.headers);
      if (!u.has("Accept"))
        u.set("Accept", c);
      if (this.token !== null)
        u.set("Authorization", `Bearer ${this.token}`);
      let f = await this.fetchImpl(`${this.baseUrl}${t}`, {
        ...a,
        headers: u,
        credentials: "same-origin"
      });
      if (!f.ok) {
        let E, _ = `HTTP ${f.status}${f.statusText ? ` ${f.statusText}` : ""}`;
        if ((f.headers.get("Content-Type") ?? "").includes("json"))
          try {
            let y = await f.json();
            if (Kn(y))
              E = y, _ = y.detail || y.title || _;
          } catch {}
        else
          try {
            let y = (await f.text()).trim();
            if (y)
              _ = y.slice(0, 200);
          } catch {}
        if (f.status === 401) {
          if (this.clearToken(), i)
            this.onUnauthorized?.();
        }
        throw new ke(_, f.status, E);
      }
      return f;
    }
    async requestJSON(t, a = {}, c = !0) {
      return await (await this.request(t, a, "application/json, application/problem+json", c)).json();
    }
    postJSON(t, a) {
      return this.requestJSON(t, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(a)
      });
    }
    capabilities(t = !0) {
      return this.requestJSON("/api/v1/capabilities", { method: "GET" }, t);
    }
    listManifest() {
      return this.requestJSON("/api/v1/uploads", { method: "GET" });
    }
    listStorage() {
      return this.requestJSON("/api/v1/storage/uploads", { method: "GET" });
    }
    inspect(t) {
      let a = { url_or_key: t };
      return this.postJSON("/api/v1/uploads/inspect", a);
    }
    async getUpload(t) {
      let a = await this.request("/api/v1/uploads/get", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(t)
      }, "application/octet-stream, application/problem+json, */*"), c = await a.blob(), i = a.headers.get("Content-Type") ?? "application/octet-stream", u = a.headers.get("X-Airplan-Object-Key") ?? "", f = Hn(a.headers.get("Content-Disposition")), E = X(f ?? (u ? Mt(u) : void 0));
      return { blob: c, filename: E, contentType: i, objectKey: u };
    }
    protect(t, a) {
      let c = { url_or_key: t };
      if (a && a.length > 0)
        c.reason = a;
      return this.postJSON("/api/v1/uploads/protect", c);
    }
    unprotect(t) {
      let a = { url_or_key: t };
      return this.postJSON("/api/v1/uploads/unprotect", a);
    }
    deleteUpload(t, a = !1) {
      let c = { url_or_key: t, force: a };
      return this.postJSON("/api/v1/uploads/delete", c);
    }
    uploadDocument(t, a) {
      let c = new FormData;
      if (c.append("metadata", JSON.stringify(t)), typeof Blob < "u" && a instanceof Blob) {
        let i = a instanceof File ? X(a.name, t.name || "document.md") : X(t.name, "document.md");
        c.append("document", a, i);
      } else {
        let i = a, u = X(i.filename, "document.md"), f = new Blob([i.content], {
          type: i.contentType ?? "text/plain; charset=utf-8"
        });
        c.append("document", f, u);
      }
      return this.requestJSON("/api/v1/uploads/documents", {
        method: "POST",
        body: c
      });
    }
    uploadCollection(t, a) {
      let c = new FormData;
      c.append("metadata", JSON.stringify(t));
      for (let i of a)
        c.append("files", i, X(i.name, "file"));
      return this.requestJSON("/api/v1/uploads/collections", {
        method: "POST",
        body: c
      });
    }
    sync(t) {
      return this.postJSON("/api/v1/sync", t);
    }
    previewPurge(t) {
      return this.postJSON("/api/v1/purge/preview", t);
    }
    executePurge(t) {
      return this.postJSON("/api/v1/purge", t);
    }
  }

  var rn = new Map, qn = new DOMParser, Pt = new WeakMap;
  function W(t) {
    let a = rn.get(t);
    if (!a)
      a = qn.parseFromString(t, "image/svg+xml").documentElement, rn.set(t, a);
    return document.importNode(a, !0);
  }
  function Tt(t) {
    t.replaceChildren();
  }
  function e(t, a, c) {
    let i = document.createElement(t);
    if (a)
      i.className = a;
    if (c !== void 0)
      i.textContent = c;
    return i;
  }
  function R(t) {
    let a = document.createElement("button");
    if (a.type = t.type ?? "button", t.className)
      a.className = t.className;
    if (t.title)
      a.title = t.title;
    if (t.ariaLabel)
      a.setAttribute("aria-label", t.ariaLabel);
    if (t.disabled)
      a.disabled = !0;
    if (t.icon)
      a.append(W(t.icon));
    if (t.label !== void 0) {
      let c = e("span", "btn-label", t.label);
      a.append(c);
    }
    if (t.onClick)
      a.addEventListener("click", t.onClick);
    return a;
  }
  function _e(t, a = "Copy", c = "Copied", i = "btn btn-ghost btn-sm") {
    let u = e("button", i);
    u.type = "button", u.title = a, u.setAttribute("aria-label", a), u.append(W(Bt), W(Nt), W($t));
    let f = e("span", "btn-label", a);
    return u.append(f), u.addEventListener("click", () => {
      Vn(u, f, t(), a, c);
    }), u;
  }
  async function Vn(t, a, c, i, u) {
    let f = Pt.get(t);
    if (f !== void 0)
      window.clearTimeout(f);
    let E = !1;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function")
      try {
        await navigator.clipboard.writeText(c), E = !0;
      } catch {
        E = !1;
      }
    if (t.classList.remove("is-copied", "is-failed"), E)
      t.classList.add("is-copied"), a.textContent = u;
    else
      t.classList.add("is-failed"), a.textContent = "Copy failed";
    let _ = window.setTimeout(() => {
      t.classList.remove("is-copied", "is-failed"), a.textContent = i, Pt.delete(t);
    }, 1500);
    Pt.set(t, _);
  }
  function P(t, a = "neutral", c) {
    let i = e("span", `badge badge--${a}`);
    if (c)
      i.append(W(c));
    return i.append(e("span", void 0, t)), i;
  }
  function U(t, a, c) {
    let i = e("div", `alert alert--${t}`);
    if (i.setAttribute("role", t === "danger" ? "alert" : "status"), c)
      i.append(W(c));
    let u = e("div", "alert-body", a);
    return i.append(u), i;
  }
  function ae(t, a, c = "btn btn-ghost btn-sm", i) {
    let u = ce(t);
    if (!u)
      return null;
    let f = document.createElement("a");
    if (f.href = u, f.target = "_blank", f.rel = "noopener noreferrer", f.className = c, i)
      f.append(W(i));
    return f.append(e("span", void 0, a)), f;
  }
  function sn(t, a) {
    let c = X(a), i = URL.createObjectURL(t), u = document.createElement("a");
    u.href = i, u.download = c, u.hidden = !0, document.body.append(u), u.click(), u.remove(), window.setTimeout(() => {
      URL.revokeObjectURL(i);
    }, 1000);
  }

  var cn = "airplan-ui-mode";
  function zn() {
    try {
      let t = window.localStorage.getItem(cn);
      if (t === "light" || t === "dark" || t === "system")
        return t;
    } catch {}
    return "system";
  }
  function Jn(t) {
    try {
      window.localStorage.setItem(cn, t);
    } catch {}
  }
  function ln(t) {
    document.documentElement.dataset.uiTheme = t;
  }
  function Wn() {
    let t = document.getElementById("app");
    if (!t)
      return;
    let a = t, c = zn();
    ln(c);
    let i = "booting", u = "", f = "", E = !1, _ = null, x = "uploads", y = "manifest", T = [], xe = [], de = !1, we = [], lt = [], Fe = !1, Ce = !1, Ue = "", He = "", ct = "", dt = "all", pt = !1, ut = "newest", H = null, Ke = !1, K = "", q = null, se = "", pe = !1, Q = null, V = null, ue = !1, ee = !1, me = "", mt = "document", oe = "write", ft = "plan.md", Me = "", Re = "", te = null, qe = "", Ve = "", ze = "", Je = "", B = [], We = "", Ge = "", re = !1, G = "", fe = null, Ye = !0, gt = !1, Le = !1, Se = "", D = null, bt = "manifest", Xe = "", Qe = "", et = !1, tt = !1, nt = !1, le = !1, ge = !1, ie = "", Ie = null, Y = new Set, De = null, be = e("div", "uploads-results"), S = new Lt({
      onUnauthorized: () => {
        Et(), i = "signed-out", u = "", f = "Session unauthorized or token rejected. Enter a bearer token to continue.", b();
      }
    });
    function Et() {
      S.clearToken(), _ = null, T = [], xe = [], de = !1, we = [], lt = [], Fe = !1, Ce = !1, Ue = "", He = "", H = null, Ke = !1, K = "", q = null, se = "", V = null, ue = !1, ee = !1, me = "", Re = "", te = null, B = [], re = !1, G = "", fe = null, D = null, Se = "", Ie = null, Y = new Set, De = null, ie = "", ge = !1;
    }
    function dn(n) {
      c = n, ln(n), Jn(n), b();
    }
    function vt() {
      let n = e("div", "mode-toggle");
      n.setAttribute("role", "group"), n.setAttribute("aria-label", "Theme mode");
      let r = [
        { mode: "system", label: "System", icon: zt },
        { mode: "light", label: "Light", icon: Vt },
        { mode: "dark", label: "Dark", icon: qt }
      ];
      for (let l of r) {
        let m = c === l.mode, p = R({
          className: m ? "active" : void 0,
          icon: l.icon,
          label: l.label,
          ariaLabel: `${l.label} theme`,
          onClick: () => dn(l.mode)
        });
        p.setAttribute("aria-pressed", String(m)), n.append(p);
      }
      return n;
    }
    async function pn() {
      i = "booting", b();
      try {
        _ = await S.capabilities(!1), i = "ambient", b(), await ne(y);
      } catch (n) {
        if (n instanceof ke && n.status === 401) {
          i = "signed-out", u = "", f = "", b();
          return;
        }
        i = "signed-out", u = F(n), b();
      }
    }
    async function un(n) {
      let r = n.trim();
      if (!r) {
        u = "Enter a bearer token to continue.", b();
        return;
      }
      E = !0, u = "", f = "", S.setToken(r), b();
      try {
        _ = await S.capabilities(!1), i = "token", E = !1, x = "uploads", b(), await ne(y);
      } catch (l) {
        if (S.clearToken(), E = !1, i = "signed-out", l instanceof ke && l.status === 401)
          u = "Bearer token was rejected by the server.";
        else
          u = F(l);
        b();
      }
    }
    function mn() {
      Et(), i = "signed-out", f = "Signed out. In-memory token and cached state cleared.", u = "", b();
    }
    async function ne(n) {
      Ce = !0, Ue = "", Pe();
      try {
        if (n === "manifest") {
          let r = await S.listManifest();
          T = Xt(r.records).map(Qt), xe = r.warnings, de = !0;
        } else {
          let r = await S.listStorage();
          we = r.uploads.map(en), lt = r.warnings, Fe = !0;
        }
      } catch (r) {
        if (i === "signed-out")
          return;
        Ue = F(r);
      } finally {
        if (Ce = !1, i !== "signed-out")
          b();
      }
    }
    async function At(n) {
      H = n, Ke = !0, K = "", q = null, se = "", b();
      try {
        q = await S.inspect(n.target);
      } catch (r) {
        if (i === "signed-out")
          return;
        K = F(r);
      } finally {
        if (Ke = !1, i !== "signed-out")
          b();
      }
    }
    function ht() {
      H = null, q = null, K = "", se = "", b();
    }
    async function at(n, r) {
      Q = n, K = "", b();
      try {
        let l = await S.getUpload(r);
        sn(l.blob, l.filename);
      } catch (l) {
        if (i === "signed-out")
          return;
        K = F(l);
      } finally {
        if (Q = null, i !== "signed-out")
          b();
      }
    }
    async function Ut(n, r) {
      if (!q)
        return;
      let l = je(q.marker_key, q.id);
      pe = !0, K = "", se = "", b();
      try {
        if (n)
          await S.protect(l, r.trim() || void 0), se = "Upload marked as purge-protected.";
        else
          await S.unprotect(l), se = "Purge protection removed.";
        q = await S.inspect(l), await ne(y);
      } catch (m) {
        if (i === "signed-out")
          return;
        K = F(m);
      } finally {
        if (pe = !1, i !== "signed-out")
          b();
      }
    }
    function St(n) {
      V = n, ue = !1, ee = !1, me = "", b();
    }
    async function fn() {
      if (!V)
        return;
      let n = V;
      ee = !0, me = "", b();
      try {
        if (await S.deleteUpload(n.target, ue), V = null, ue = !1, H && H.target === n.target)
          H = null, q = null;
        He = `Deleted ${n.label}.`, await ne(y);
      } catch (r) {
        if (i === "signed-out")
          return;
        if (r instanceof ke && r.problem?.code === "upload_protected")
          V = {
            ...n,
            isProtected: !0,
            protectReason: r.problem.protect_reason ?? n.protectReason
          }, me = F(r);
        else
          me = F(r);
      } finally {
        if (ee = !1, i !== "signed-out")
          b();
      }
    }
    async function gn() {
      if (G = "", fe = null, oe === "file" && !te) {
        G = "Select a document file to upload.", b();
        return;
      }
      if (oe === "write" && Re.length === 0) {
        G = "Enter document content to publish.", b();
        return;
      }
      let n = {}, r = oe === "file" ? te.name : ft.trim() || "plan.md";
      if (r)
        n.name = r;
      if (oe === "write" && Me)
        n.format = Me;
      if (qe.trim())
        n.title = qe.trim();
      if (Ve.trim())
        n.slug = Ve.trim();
      if (ze.trim())
        n.lang = ze.trim();
      if (Je.trim())
        n.repository_url = Je.trim();
      re = !0, b();
      try {
        let l = oe === "file" ? te : {
          filename: r,
          content: Re,
          contentType: Me === "html" ? "text/html; charset=utf-8" : Me === "md" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8"
        };
        if (fe = await S.uploadDocument(n, l), oe === "write")
          Re = "";
        else
          te = null;
        await ne(y);
      } catch (l) {
        if (i === "signed-out")
          return;
        G = F(l);
      } finally {
        if (re = !1, i !== "signed-out")
          b();
      }
    }
    async function bn() {
      if (G = "", fe = null, B.length === 0) {
        G = "Select at least one file for the collection.", b();
        return;
      }
      let n = {};
      if (We.trim())
        n.title = We.trim();
      if (Ge.trim())
        n.repository_url = Ge.trim();
      re = !0, b();
      try {
        fe = await S.uploadCollection(n, B), B = [], await ne(y);
      } catch (r) {
        if (i === "signed-out")
          return;
        G = F(r);
      } finally {
        if (re = !1, i !== "signed-out")
          b();
      }
    }
    async function vn() {
      Le = !0, Se = "", b();
      try {
        if (D = await S.sync({
          dry_run: Ye,
          prune: gt
        }), !Ye)
          await ne("manifest");
      } catch (n) {
        if (i === "signed-out")
          return;
        Se = F(n);
      } finally {
        if (Le = !1, i !== "signed-out")
          b();
      }
    }
    async function hn() {
      ie = "", De = null, ge = !1;
      let n;
      if (Xe.trim()) {
        let r = new Date(Xe.trim());
        if (Number.isNaN(r.getTime())) {
          ie = "Invalid Created before date/time.", b();
          return;
        }
        n = r.toISOString();
      }
      if (!et && !n && !Qe.trim()) {
        ie = "Specify Created before, a Slug filter, or check All uploads.", b();
        return;
      }
      nt = !0, b();
      try {
        let r = await S.previewPurge({
          source: bt,
          created_before: n,
          slug: Qe.trim() || void 0,
          all: et,
          include_versioned: tt
        });
        Ie = r, Y = new Set(r.candidates.map((l) => l.upload_id));
      } catch (r) {
        if (i === "signed-out")
          return;
        ie = F(r);
      } finally {
        if (nt = !1, i !== "signed-out")
          b();
      }
    }
    async function yn() {
      if (Y.size === 0)
        return;
      le = !0, ie = "", b();
      try {
        De = await S.executePurge({
          upload_ids: Array.from(Y),
          include_versioned: tt
        }), ge = !1, Ie = null, Y = new Set, await ne(y);
      } catch (n) {
        if (i === "signed-out")
          return;
        ie = F(n);
      } finally {
        if (le = !1, i !== "signed-out")
          b();
      }
    }
    function b() {
      if (Tt(a), i === "booting") {
        a.append(kn());
        return;
      }
      if (i === "signed-out") {
        a.append(_n());
        return;
      }
      let n = e("div", "ui-shell");
      if (n.append(xn(), wn()), H !== null)
        n.append(Rn());
      if (V !== null)
        n.append(Pn());
      a.append(n);
    }
    function kn() {
      let n = e("main", "auth-screen"), r = e("section", "card auth-card"), l = e("div", "auth-card-top");
      return l.append(e("h1", "brand-title", "Airplan"), vt()), r.append(l, e("p", "muted-copy", "Checking server access…")), n.append(r), n;
    }
    function _n() {
      let n = e("main", "auth-screen"), r = e("section", "card auth-card"), l = e("div", "auth-card-top"), m = e("div", "brand-block");
      if (m.append(e("h1", "brand-title", "Airplan")), m.append(e("p", "muted-copy", "Single-user management interface")), l.append(m, vt()), r.append(l), f)
        r.append(U("info", f, $e));
      if (u)
        r.append(U("danger", u, N));
      let p = U("info", "Your bearer token is held strictly in memory for this browser tab only. It is never saved in browser storage or cookies, and clears on refresh or sign-out.", xt);
      r.append(p);
      let o = e("form", "stack-form"), s = e("label", "field");
      s.append(e("span", "field-label", "Server bearer token"));
      let g = document.createElement("input");
      g.type = "password", g.className = "input", g.autocomplete = "current-password", g.placeholder = "Paste server bearer token", g.required = !0, g.disabled = E, s.append(g), o.append(s);
      let d = e("div", "form-actions"), v = R({
        type: "submit",
        className: "btn btn-primary",
        icon: xt,
        label: E ? "Signing in…" : "Sign in",
        disabled: E
      });
      return d.append(v), o.append(d), o.addEventListener("submit", (h) => {
        h.preventDefault();
        let C = g.value;
        g.value = "", un(C);
      }), r.append(o), n.append(r), n;
    }
    function xn() {
      let n = e("header", "top-bar"), r = e("div", "top-bar-inner"), l = e("div", "top-bar-brand");
      if (l.append(e("span", "brand-name", "Airplan")), _)
        l.append(P(`v${_.server_version}`, "neutral"));
      let m = e("nav", "tab-nav");
      m.setAttribute("aria-label", "Primary navigation");
      let p = [
        { id: "uploads", label: "Uploads", icon: kt },
        { id: "publish", label: "Publish", icon: Ae },
        { id: "maintenance", label: "Maintenance", icon: rt },
        { id: "connect", label: "Connect", icon: Zt }
      ];
      for (let s of p) {
        let g = x === s.id, d = R({
          className: g ? "tab-button active" : "tab-button",
          icon: s.icon,
          label: s.label,
          onClick: () => {
            x = s.id, b();
          }
        });
        if (g)
          d.setAttribute("aria-current", "page");
        m.append(d);
      }
      let o = e("div", "top-bar-controls");
      if (o.append(vt()), i === "token")
        o.append(R({
          className: "btn btn-ghost btn-sm",
          icon: Ht,
          label: "Sign out",
          onClick: mn
        }));
      return r.append(l, m, o), n.append(r), n;
    }
    function wn() {
      let n = e("main", "workspace");
      switch (x) {
        case "uploads":
          n.append(Cn());
          break;
        case "publish":
          n.append(Tn());
          break;
        case "maintenance":
          n.append(Sn());
          break;
        case "connect":
          n.append(Bn());
          break;
      }
      return n;
    }
    function Cn() {
      let n = e("section", "view-section"), r = e("div", "section-header"), l = e("div", "section-heading-group");
      l.append(e("h1", "section-title", "Uploads"));
      let m = e("div", "mode-toggle");
      m.setAttribute("role", "group"), m.setAttribute("aria-label", "Upload listing source");
      for (let w of [
        { id: "manifest", label: "Manifest" },
        { id: "storage", label: "Storage" }
      ]) {
        let L = y === w.id, Z = R({
          className: L ? "active" : void 0,
          label: w.label,
          onClick: () => {
            if (y === w.id)
              return;
            if (y = w.id, b(), w.id === "manifest" && !de || w.id === "storage" && !Fe)
              ne(w.id);
          }
        });
        Z.setAttribute("aria-pressed", String(L)), m.append(Z);
      }
      let p = e("div", "section-actions");
      if (p.append(m, R({
        className: "btn btn-secondary btn-sm",
        icon: rt,
        label: Ce ? "Refreshing…" : "Refresh",
        disabled: Ce,
        onClick: () => {
          ne(y);
        }
      })), r.append(l, p), n.append(r), He)
        n.append(U("success", He, $e));
      if (Ue)
        n.append(U("danger", Ue, N));
      let o = y === "manifest" ? xe : lt;
      if (o.length > 0)
        n.append(U("warning", `Warnings (${o.length}): ${o.join(" | ")}`, N));
      let s = e("div", "filter-bar card"), g = e("div", "search-box");
      g.append(W(wt));
      let d = document.createElement("input");
      d.type = "search", d.className = "input input-search", d.placeholder = "Search title, slug, key, ID, or URL…", d.value = ct, d.setAttribute("aria-label", "Filter uploads"), d.addEventListener("input", () => {
        ct = d.value, Pe();
      }), g.append(d);
      let v = document.createElement("select");
      v.className = "select", v.setAttribute("aria-label", "Kind filter");
      for (let w of [
        { value: "all", label: "All kinds" },
        { value: "document", label: "Documents" },
        { value: "collection", label: "Collections" }
      ]) {
        let L = document.createElement("option");
        L.value = w.value, L.textContent = w.label, v.append(L);
      }
      v.value = dt, v.addEventListener("change", () => {
        dt = v.value, Pe();
      });
      let h = document.createElement("select");
      h.className = "select", h.setAttribute("aria-label", "Sort uploads");
      for (let w of [
        { value: "newest", label: "Newest first" },
        { value: "oldest", label: "Oldest first" },
        { value: "size", label: "Largest first" },
        { value: "title", label: "Title (A–Z)" }
      ]) {
        let L = document.createElement("option");
        L.value = w.value, L.textContent = w.label, h.append(L);
      }
      h.value = ut, h.addEventListener("change", () => {
        ut = h.value, Pe();
      });
      let C = e("label", "checkbox-label"), k = document.createElement("input");
      return k.type = "checkbox", k.checked = pt, k.addEventListener("change", () => {
        pt = k.checked, Pe();
      }), C.append(k, e("span", void 0, "Protected only")), s.append(g, v, h, C), n.append(s), Pe(), n.append(be), n;
    }
    function Pe() {
      Tt(be);
      let n = y === "manifest" ? T : we;
      if (Ce && !(y === "manifest" ? de : Fe)) {
        be.append(e("div", "card empty-state", `Loading ${y} uploads…`));
        return;
      }
      let l = nn(tn(n, {
        query: ct,
        kind: dt,
        protectedOnly: pt
      }), ut);
      if (n.length === 0) {
        let v = e("div", "card empty-state");
        v.append(e("p", "muted-copy", y === "manifest" ? "No active uploads in the server manifest yet." : "No uploads found in remote storage.")), v.append(R({
          className: "btn btn-primary btn-sm",
          icon: jt,
          label: "Publish upload",
          onClick: () => {
            x = "publish", b();
          }
        })), be.append(v);
        return;
      }
      if (l.length === 0) {
        be.append(e("div", "card empty-state", "No uploads match the current filter criteria."));
        return;
      }
      let m = e("p", "results-summary", `Showing ${l.length} of ${n.length} ${y} upload${n.length === 1 ? "" : "s"}`);
      be.append(m);
      let p = e("div", "card table-card"), o = e("table", "uploads-table"), s = document.createElement("thead"), g = document.createElement("tr");
      for (let v of ["Upload", "Details", "Size", "Created", "Actions"]) {
        let h = document.createElement("th");
        h.textContent = v, g.append(h);
      }
      s.append(g), o.append(s);
      let d = document.createElement("tbody");
      for (let v of l)
        d.append(Mn(v));
      o.append(d), p.append(o), be.append(p);
    }
    function Mn(n) {
      let r = document.createElement("tr"), l = e("td", "col-upload"), m = R({
        className: "row-title-link",
        label: n.title,
        onClick: () => {
          At(n);
        }
      });
      l.append(m);
      let p = [n.id];
      if (n.slug && n.slug !== n.title)
        p.unshift(n.slug);
      l.append(e("div", "row-subtext mono", p.join(" · ")));
      let o = e("td", "col-details"), s = e("div", "badge-row");
      if (n.kind === "collection")
        s.append(P("Collection", "info", kt));
      else if (n.kind === "document")
        s.append(P("Document", "neutral", Ot));
      else
        s.append(P("Unknown", "neutral"));
      if (n.format)
        s.append(P(n.format, "neutral"));
      if (n.revision !== void 0) {
        let k = n.latestRevision !== void 0 ? `Rev ${n.revision}/${n.latestRevision}` : `Rev ${n.revision}`;
        s.append(P(k, "neutral"));
      }
      if (n.protected) {
        let k = P("Protected", "success", ot);
        if (n.protectReason)
          k.title = n.protectReason;
        s.append(k);
      }
      if (n.conflict)
        s.append(P("Conflict", "danger", N));
      o.append(s);
      let g = e("td", "col-size");
      if (g.append(e("span", void 0, A(n.bytes))), n.objects !== void 0 && n.objects > 0)
        g.append(e("div", "row-subtext", `${n.objects} object${n.objects === 1 ? "" : "s"}`));
      let d = e("td", "col-time", ye(n.time)), v = e("td", "col-actions"), h = e("div", "row-actions"), C = ae(n.url, "Open", "btn btn-ghost btn-sm", he);
      if (C)
        h.append(C);
      if (ce(n.url))
        h.append(_e(() => ce(n.url) ?? n.url, "Copy link"));
      return h.append(R({
        className: "btn btn-ghost btn-sm",
        icon: $e,
        label: "Inspect",
        onClick: () => {
          At(n);
        }
      })), h.append(R({
        className: "btn btn-ghost-danger btn-sm",
        icon: Ee,
        label: "Delete",
        onClick: () => {
          St({
            target: n.target,
            label: n.title,
            isProtected: n.protected,
            protectReason: n.protectReason
          });
        }
      })), v.append(h), r.append(l, o, g, d, v), r;
    }
    function Rn() {
      let n = e("div", "drawer-backdrop");
      n.addEventListener("click", (o) => {
        if (o.target === n)
          ht();
      });
      let r = e("aside", "drawer");
      r.setAttribute("role", "dialog"), r.setAttribute("aria-modal", "true"), r.setAttribute("aria-label", "Upload inspection");
      let l = e("div", "drawer-header"), m = e("div", "drawer-title-wrap");
      if (m.append(e("h2", "drawer-title", H?.title || "Inspect upload")), H)
        m.append(e("div", "row-subtext mono", H.id));
      l.append(m, R({
        className: "btn btn-ghost btn-sm",
        icon: _t,
        ariaLabel: "Close inspection",
        onClick: ht
      })), r.append(l);
      let p = e("div", "drawer-body");
      if (Ke)
        p.append(e("p", "muted-copy", "Inspecting upload marker and objects…"));
      else if (K && !q)
        p.append(U("danger", K, N));
      else if (q) {
        let o = q, s = je(o.marker_key, o.id), g = H?.url || o.page?.url || "";
        if (se)
          p.append(U("success", se, $e));
        if (K)
          p.append(U("danger", K, N));
        if (o.error)
          p.append(U("danger", `Marker error: ${o.error}`, N));
        if (o.revision_error)
          p.append(U("warning", `Revision error: ${o.revision_error}`, N));
        if (o.warnings.length > 0)
          p.append(U("warning", o.warnings.join(" | "), N));
        let d = e("div", "drawer-actions"), v = ae(g, "Open page", "btn btn-primary btn-sm", he);
        if (v)
          d.append(v);
        if (ce(g))
          d.append(_e(() => ce(g) ?? g, "Copy URL", "Copied", "btn btn-secondary btn-sm"));
        if (o.page) {
          let M = `page:${s}`;
          d.append(R({
            className: "btn btn-secondary btn-sm",
            icon: Be,
            label: Q === M ? "Downloading…" : "Download page",
            disabled: Q !== null,
            onClick: () => {
              at(M, { url_or_key: s });
            }
          }));
        }
        if (o.source) {
          let M = `source:${s}`;
          d.append(R({
            className: "btn btn-secondary btn-sm",
            icon: Be,
            label: Q === M ? "Downloading…" : "Download source",
            disabled: Q !== null,
            onClick: () => {
              at(M, { url_or_key: s, source: !0 });
            }
          }));
        }
        if (o.diff) {
          let M = `diff:${s}`;
          d.append(R({
            className: "btn btn-secondary btn-sm",
            icon: Be,
            label: Q === M ? "Downloading…" : "Download diff",
            disabled: Q !== null,
            onClick: () => {
              at(M, { url_or_key: s, diff: !0 });
            }
          }));
        }
        p.append(d);
        let h = e("div", "subcard"), C = e("div", "badge-row"), k = o.state === "complete" ? "success" : o.state === "incomplete" ? "warning" : "danger";
        if (C.append(P(o.state, k)), o.kind)
          C.append(P(o.kind, "neutral"));
        if (o.format)
          C.append(P(o.format, "neutral"));
        if (o.protected)
          C.append(P("Protected", "success", ot));
        h.append(C);
        let w = e("dl", "kv-grid"), L = [
          ["Upload ID", o.id],
          ["Marker key", o.marker_key],
          ["Created", ye(o.created_at)],
          ["Objects", String(o.objects)],
          ["Total bytes", A(o.bytes)],
          ["Marker version", o.marker_version !== void 0 ? `v${o.marker_version}` : "—"],
          ["Producer", o.producer_version || "—"],
          ["Renderer", o.renderer_version !== void 0 ? `gen ${o.renderer_version}` : "—"]
        ];
        if (o.revision !== void 0)
          L.push([
            "Revision",
            o.latest_revision !== void 0 ? `${o.revision} of ${o.latest_revision}` : String(o.revision)
          ]);
        for (let [M, I] of L)
          w.append(e("dt", void 0, M), e("dd", "mono", I));
        if (o.repository_url) {
          let M = ae(o.repository_url, o.repository_url, "inline-link");
          w.append(e("dt", void 0, "Repository"));
          let I = e("dd");
          I.append(M ?? e("span", "mono", o.repository_url)), w.append(I);
        }
        if (o.latest_url) {
          let M = ae(o.latest_url, "Open latest revision", "inline-link");
          w.append(e("dt", void 0, "Latest revision"));
          let I = e("dd");
          I.append(M ?? e("span", "mono", o.latest_url)), w.append(I);
        }
        if (h.append(w), p.append(h), o.versions && o.versions.revisions.length > 0) {
          let M = e("div", "subcard");
          M.append(e("h3", "subcard-title", "Revisions"));
          let I = e("ul", "object-list");
          for (let O of o.versions.revisions) {
            let It = e("li", "object-item"), Dt = e("div", "object-info"), Ze = e("div", "object-name-row");
            if (Ze.append(e("strong", void 0, `Revision ${O.number}`)), O.number === o.versions.current_revision)
              Ze.append(P("Current", "info"));
            if (O.number === o.versions.latest_revision)
              Ze.append(P("Latest", "success"));
            if (O.deleted)
              Ze.append(P("Deleted", "danger"));
            Dt.append(Ze, e("div", "row-subtext", O.deleted ? `Deleted ${ye(O.deleted_at)}` : `Created ${ye(O.created_at)}`));
            let yt = e("div", "object-actions");
            if (!O.deleted && O.url) {
              let Ne = ae(O.url, "Open", "btn btn-ghost btn-sm", he);
              if (Ne)
                yt.append(Ne);
            }
            if (!O.deleted && O.diff_url) {
              let Ne = ae(O.diff_url, "Diff", "btn btn-ghost btn-sm", he);
              if (Ne)
                yt.append(Ne);
            }
            It.append(Dt, yt), I.append(It);
          }
          M.append(I), p.append(M);
        }
        let Z = e("div", "subcard");
        if (Z.append(e("h3", "subcard-title", "Purge protection")), o.protected)
          Z.append(e("p", "muted-copy", `Protected${o.protected_at ? ` since ${ye(o.protected_at)}` : ""}.${o.protect_reason ? ` Reason: ${o.protect_reason}` : ""}`)), Z.append(R({
            className: "btn btn-secondary btn-sm",
            icon: Jt,
            label: pe ? "Updating…" : "Unprotect",
            disabled: pe,
            onClick: () => {
              Ut(!1, "");
            }
          }));
        else {
          let M = e("form", "inline-form"), I = document.createElement("input");
          I.type = "text", I.className = "input", I.maxLength = 256, I.placeholder = "Optional protection reason (<= 256 chars)", I.disabled = pe, M.append(I, R({
            type: "submit",
            className: "btn btn-secondary btn-sm",
            icon: Ft,
            label: pe ? "Protecting…" : "Protect",
            disabled: pe
          })), M.addEventListener("submit", (O) => {
            O.preventDefault(), Ut(!0, I.value);
          }), Z.append(M);
        }
        p.append(Z);
        let z = e("div", "subcard");
        z.append(e("h3", "subcard-title", "Objects"));
        let Te = e("ul", "object-list"), j = [];
        if (o.page)
          j.push({ obj: o.page, downloadReq: { url_or_key: s } });
        if (o.source)
          j.push({ obj: o.source, downloadReq: { url_or_key: s, source: !0 } });
        if (o.diff)
          j.push({ obj: o.diff, downloadReq: { url_or_key: s, diff: !0 } });
        for (let M of o.pages ?? [])
          if (j.push({
            obj: M.page,
            downloadReq: { url_or_key: s, page: M.path }
          }), M.source)
            j.push({
              obj: M.source,
              downloadReq: { url_or_key: s, page: M.path, source: !0 }
            });
        for (let M of o.assets ?? [])
          j.push({
            obj: M,
            downloadReq: { url_or_key: s, asset: M.name }
          });
        for (let M of o.files)
          j.push({
            obj: M,
            downloadReq: { url_or_key: M.key }
          });
        if (j.length === 0)
          z.append(e("p", "muted-copy", "No declared objects."));
        else {
          for (let M of j)
            Te.append(Ln(M.obj, M.downloadReq));
          z.append(Te);
        }
        p.append(z);
        let J = e("div", "subcard subcard--danger");
        J.append(e("h3", "subcard-title", "Delete upload"), e("p", "muted-copy", "Permanently remove all objects and append a manifest tombstone."), R({
          className: "btn btn-danger btn-sm",
          icon: Ee,
          label: "Delete upload",
          onClick: () => {
            St({
              target: s,
              label: o.title || H?.title || o.id,
              isProtected: Boolean(o.protected),
              protectReason: o.protect_reason
            });
          }
        })), p.append(J);
      }
      return r.append(p), n.append(r), n;
    }
    function Ln(n, r) {
      let l = e("li", "object-item"), m = e("div", "object-info"), p = e("div", "object-name-row");
      p.append(P(n.role, "neutral"), e("span", "mono", n.name), P(n.exists ? "Exists" : "Missing", n.exists ? "success" : "danger")), m.append(p, e("div", "row-subtext mono", `${n.key} · ${A(n.bytes)}${n.expected_known ? ` (expected ${A(n.expected_bytes)})` : ""}`));
      let o = e("div", "object-actions"), s = ae(n.url, "Open", "btn btn-ghost btn-sm", he);
      if (s)
        o.append(s);
      if (n.exists) {
        let g = `obj:${n.key}`;
        o.append(R({
          className: "btn btn-ghost btn-sm",
          icon: Be,
          label: Q === g ? "Saving…" : "Get",
          disabled: Q !== null,
          onClick: () => {
            at(g, r);
          }
        }));
      }
      return l.append(m, o), l;
    }
    function Pn() {
      let n = V, r = e("div", "modal-backdrop");
      r.addEventListener("click", (p) => {
        if (p.target === r && !ee)
          V = null, b();
      });
      let l = e("div", "card modal-dialog");
      if (l.setAttribute("role", "alertdialog"), l.setAttribute("aria-modal", "true"), l.setAttribute("aria-label", "Confirm upload deletion"), l.append(e("h2", "modal-title", "Delete upload?"), e("p", "muted-copy", `This permanently deletes "${n.label}" (${n.target}) from storage and records a manifest tombstone.`)), n.isProtected) {
        l.append(U("warning", `This upload is purge-protected.${n.protectReason ? ` Reason: ${n.protectReason}` : ""} Confirm force deletion below to remove it.`, ot));
        let p = e("label", "checkbox-label"), o = document.createElement("input");
        o.type = "checkbox", o.checked = ue, o.disabled = ee, o.addEventListener("change", () => {
          ue = o.checked, b();
        }), p.append(o, e("span", void 0, "Force delete this protected upload")), l.append(p);
      }
      if (me)
        l.append(U("danger", me, N));
      let m = e("div", "modal-actions");
      return m.append(R({
        className: "btn btn-secondary",
        label: "Cancel",
        disabled: ee,
        onClick: () => {
          V = null, b();
        }
      }), R({
        className: "btn btn-danger",
        icon: Ee,
        label: ee ? "Deleting…" : "Delete permanently",
        disabled: ee || n.isProtected && !ue,
        onClick: () => {
          fn();
        }
      })), l.append(m), r.append(l), r;
    }
    function Tn() {
      let n = e("section", "view-section"), r = e("div", "section-header");
      r.append(e("h1", "section-title", "Publish"));
      let l = e("div", "mode-toggle");
      l.setAttribute("role", "group"), l.setAttribute("aria-label", "Publish kind");
      for (let m of [
        { id: "document", label: "Document" },
        { id: "collection", label: "Collection" }
      ]) {
        let p = mt === m.id, o = R({
          className: p ? "active" : void 0,
          label: m.label,
          onClick: () => {
            mt = m.id, G = "", b();
          }
        });
        o.setAttribute("aria-pressed", String(p)), l.append(o);
      }
      if (r.append(l), n.append(r), G)
        n.append(U("danger", G, N));
      if (fe)
        n.append(En(fe));
      if (mt === "document")
        n.append(An());
      else
        n.append(Un());
      return n;
    }
    function En(n) {
      let r = e("div", "card result-banner"), l = e("div", "result-banner-top");
      l.append(e("strong", void 0, `Published ${n.kind}: ${n.title || n.slug || n.id}`), P(A(n.bytes), "success")), r.append(l);
      let m = e("div", "result-url-row"), p = ce(n.url);
      if (p) {
        let o = ae(p, p, "inline-link mono");
        if (o)
          m.append(o);
        m.append(_e(() => p, "Copy URL"));
      } else
        m.append(e("span", "mono", n.url));
      if (r.append(m), n.warnings.length > 0)
        r.append(U("warning", n.warnings.join(" | "), N));
      return r;
    }
    function An() {
      let n = e("div", "card form-card"), r = e("div", "mode-toggle");
      r.setAttribute("role", "group"), r.setAttribute("aria-label", "Document input method");
      for (let s of [
        { id: "write", label: "Write / Paste" },
        { id: "file", label: "Upload File" }
      ]) {
        let g = oe === s.id, d = R({
          className: g ? "active" : void 0,
          label: s.label,
          onClick: () => {
            oe = s.id, b();
          }
        });
        d.setAttribute("aria-pressed", String(g)), r.append(d);
      }
      let l = e("form", "stack-form");
      if (l.append(r), oe === "write") {
        let s = e("div", "form-row-2"), g = e("label", "field");
        g.append(e("span", "field-label", "Filename"));
        let d = document.createElement("input");
        d.type = "text", d.className = "input", d.value = ft, d.placeholder = "plan.md", d.addEventListener("input", () => {
          ft = d.value;
        }), g.append(d);
        let v = e("label", "field");
        v.append(e("span", "field-label", "Format"));
        let h = document.createElement("select");
        h.className = "select";
        for (let w of [
          { value: "", label: "Auto-detect from filename" },
          { value: "md", label: "Markdown (md)" },
          { value: "html", label: "HTML (html)" },
          { value: "txt", label: "Text / Code (txt)" }
        ]) {
          let L = document.createElement("option");
          L.value = w.value, L.textContent = w.label, h.append(L);
        }
        h.value = Me, h.addEventListener("change", () => {
          Me = h.value;
        }), v.append(h), s.append(g, v), l.append(s);
        let C = e("label", "field");
        C.append(e("span", "field-label", "Content"));
        let k = document.createElement("textarea");
        k.className = "textarea mono", k.rows = 12, k.placeholder = `# Plan

Write or paste Markdown, HTML, or source text…`, k.value = Re, k.addEventListener("input", () => {
          Re = k.value;
        }), C.append(k), l.append(C);
      } else {
        let s = e("div", "dropzone"), g = document.createElement("input");
        g.type = "file", g.className = "dropzone-input", g.addEventListener("change", () => {
          te = g.files?.[0] ?? null, b();
        }), s.addEventListener("dragover", (v) => {
          v.preventDefault(), s.classList.add("is-dragover");
        }), s.addEventListener("dragleave", () => {
          s.classList.remove("is-dragover");
        }), s.addEventListener("drop", (v) => {
          v.preventDefault(), s.classList.remove("is-dragover");
          let h = v.dataTransfer?.files?.[0];
          if (h)
            te = h, b();
        });
        let d = e("div", "dropzone-copy");
        if (d.append(W(Ae)), te)
          d.append(e("span", "mono", `${te.name} (${A(te.size)})`));
        else
          d.append(e("span", void 0, "Drop a document file here or click to choose"));
        if (_)
          d.append(e("span", "row-subtext", `Max document size: ${A(_.limits.document_bytes)}`));
        s.append(g, d), l.append(s);
      }
      let m = e("div", "form-row-2");
      m.append(ve("Title (optional)", qe, "Custom page title", (s) => {
        qe = s;
      }), ve("Slug (optional)", Ve, "e.g. migration-plan", (s) => {
        Ve = s;
      }));
      let p = e("div", "form-row-2");
      p.append(ve("Language (optional)", ze, "e.g. go, ts, python", (s) => {
        ze = s;
      }), ve("Repository URL (optional)", Je, "https://github.com/owner/repo", (s) => {
        Je = s;
      }, "url")), l.append(m, p);
      let o = e("div", "form-actions");
      return o.append(R({
        type: "submit",
        className: "btn btn-primary",
        icon: Ae,
        label: re ? "Publishing…" : "Publish document",
        disabled: re
      })), l.append(o), l.addEventListener("submit", (s) => {
        s.preventDefault(), gn();
      }), n.append(l), n;
    }
    function Un() {
      let n = e("div", "card form-card"), r = e("form", "stack-form"), l = e("div", "dropzone"), m = document.createElement("input");
      m.type = "file", m.multiple = !0, m.className = "dropzone-input";
      let p = (d) => {
        if (!d || d.length === 0)
          return;
        let v = new Set(B.map((C) => X(C.name))), h = [...B];
        for (let C = 0;C < d.length; C += 1) {
          let k = d[C], w = X(k.name);
          if (!v.has(w))
            v.add(w), h.push(k);
        }
        B = h, b();
      };
      m.addEventListener("change", () => p(m.files)), l.addEventListener("dragover", (d) => {
        d.preventDefault(), l.classList.add("is-dragover");
      }), l.addEventListener("dragleave", () => {
        l.classList.remove("is-dragover");
      }), l.addEventListener("drop", (d) => {
        d.preventDefault(), l.classList.remove("is-dragover"), p(d.dataTransfer?.files);
      });
      let o = e("div", "dropzone-copy");
      if (o.append(W(Ae)), o.append(e("span", void 0, "Drop collection files here or click to select multiple files")), _)
        o.append(e("span", "row-subtext", `Per file max ${A(_.limits.collection_file_bytes)} · Total max ${A(_.limits.collection_total_bytes)}`));
      if (l.append(m, o), r.append(l), B.length > 0) {
        let d = B.reduce((k, w) => k + w.size, 0), v = e("div", "subcard"), h = e("div", "section-header");
        h.append(e("span", "muted-copy", `${B.length} file${B.length === 1 ? "" : "s"} · ${A(d)}`), R({
          className: "btn btn-ghost btn-sm",
          label: "Clear all",
          onClick: () => {
            B = [], b();
          }
        })), v.append(h);
        let C = e("ul", "object-list");
        B.forEach((k, w) => {
          let L = e("li", "object-item"), Z = _ !== null && k.size > _.limits.collection_file_bytes, z = e("div", "object-info");
          if (z.append(e("span", "mono", X(k.name)), e("span", "row-subtext", A(k.size))), Z)
            z.append(P("Exceeds limit", "danger"));
          L.append(z, R({
            className: "btn btn-ghost btn-sm",
            icon: _t,
            ariaLabel: `Remove ${k.name}`,
            onClick: () => {
              B = B.filter((Te, j) => j !== w), b();
            }
          })), C.append(L);
        }), v.append(C), r.append(v);
      }
      let s = e("div", "form-row-2");
      s.append(ve("Title (optional)", We, "Collection overview title", (d) => {
        We = d;
      }), ve("Repository URL (optional)", Ge, "https://github.com/owner/repo", (d) => {
        Ge = d;
      }, "url")), r.append(s);
      let g = e("div", "form-actions");
      return g.append(R({
        type: "submit",
        className: "btn btn-primary",
        icon: Ae,
        label: re ? "Publishing…" : "Publish collection",
        disabled: re
      })), r.append(g), r.addEventListener("submit", (d) => {
        d.preventDefault(), bn();
      }), n.append(r), n;
    }
    function Sn() {
      let n = e("section", "view-section");
      return n.append(e("h1", "section-title", "Maintenance")), n.append(In(), Dn()), n;
    }
    function In() {
      let n = e("div", "card");
      n.append(e("h2", "card-title", "Manifest sync"), e("p", "muted-copy", "Reconcile remote storage ownership markers into the server manifest."));
      let r = e("form", "stack-form"), l = e("div", "checkbox-row"), m = e("label", "checkbox-label"), p = document.createElement("input");
      p.type = "checkbox", p.checked = Ye, p.disabled = Le, p.addEventListener("change", () => {
        Ye = p.checked;
      }), m.append(p, e("span", void 0, "Dry run (no manifest writes)"));
      let o = e("label", "checkbox-label"), s = document.createElement("input");
      if (s.type = "checkbox", s.checked = gt, s.disabled = Le, s.addEventListener("change", () => {
        gt = s.checked;
      }), o.append(s, e("span", void 0, "Prune missing (tombstone absent uploads)")), l.append(m, o), r.append(l), r.append(e("div", "form-actions")), r.lastElementChild.append(R({
        type: "submit",
        className: "btn btn-primary",
        icon: rt,
        label: Le ? "Running sync…" : "Run sync",
        disabled: Le
      })), r.addEventListener("submit", (d) => {
        d.preventDefault(), vn();
      }), n.append(r), Se)
        n.append(U("danger", Se, N));
      if (D) {
        let d = e("div", "subcard"), v = e("dl", "kv-grid"), h = [
          ["Added", String(D.added_records.length)],
          ["Enriched", String(D.enriched_records.length)],
          ["Tombstones", String(D.tombstone_records.length)],
          ["Protection updates", String(D.protection_records.length)],
          ["Unchanged", String(D.unchanged)],
          ["Deferred", String(D.deferred)],
          ["Incomplete", String(D.incomplete)],
          ["Invalid", String(D.invalid)],
          ["Retained", String(D.retained)],
          ["Failures", String(D.failures.length)]
        ];
        for (let [C, k] of h)
          v.append(e("dt", void 0, C), e("dd", "mono", k));
        if (d.append(v), D.warnings.length > 0)
          d.append(U("warning", D.warnings.join(" | "), N));
        if (D.failures.length > 0) {
          let C = e("ul", "object-list");
          for (let k of D.failures) {
            let w = e("li", "object-item");
            w.append(e("span", "mono", `${k.operation}: ${k.marker_key}`), e("span", "muted-copy", k.error)), C.append(w);
          }
          d.append(C);
        }
        n.append(d);
      }
      return n;
    }
    function Dn() {
      let n = e("div", "card");
      n.append(e("h2", "card-title", "Two-phase purge"), e("p", "muted-copy", "Preview eligible uploads before confirming deletion by explicit upload ID."));
      let r = e("form", "stack-form"), l = e("div", "form-row-3"), m = e("label", "field");
      m.append(e("span", "field-label", "Source"));
      let p = document.createElement("select");
      p.className = "select";
      for (let L of [
        { value: "manifest", label: "Manifest" },
        { value: "storage", label: "Storage" }
      ]) {
        let Z = document.createElement("option");
        Z.value = L.value, Z.textContent = L.label, p.append(Z);
      }
      p.value = bt, p.addEventListener("change", () => {
        bt = p.value;
      }), m.append(p);
      let o = e("label", "field");
      o.append(e("span", "field-label", "Created before (local time / RFC 3339)"));
      let s = document.createElement("input");
      s.type = "datetime-local", s.className = "input", s.value = Xe, s.addEventListener("input", () => {
        Xe = s.value;
      }), o.append(s);
      let g = ve("Slug glob filter (optional)", Qe, "e.g. draft-*", (L) => {
        Qe = L;
      });
      l.append(m, o, g), r.append(l);
      let d = e("div", "checkbox-row"), v = e("label", "checkbox-label"), h = document.createElement("input");
      h.type = "checkbox", h.checked = et, h.addEventListener("change", () => {
        et = h.checked;
      }), v.append(h, e("span", void 0, "All uploads"));
      let C = e("label", "checkbox-label"), k = document.createElement("input");
      k.type = "checkbox", k.checked = tt, k.addEventListener("change", () => {
        tt = k.checked;
      }), C.append(k, e("span", void 0, "Include versioned")), d.append(v, C), r.append(d);
      let w = e("div", "form-actions");
      if (w.append(R({
        type: "submit",
        className: "btn btn-secondary",
        icon: wt,
        label: nt ? "Previewing…" : "Preview purge",
        disabled: nt || le
      })), r.append(w), r.addEventListener("submit", (L) => {
        L.preventDefault(), hn();
      }), n.append(r), ie)
        n.append(U("danger", ie, N));
      if (Ie)
        n.append(Zn(Ie));
      if (De)
        n.append(Nn(De));
      return n;
    }
    function Zn(n) {
      let r = e("div", "subcard"), l = e("div", "badge-row");
      if (l.append(P(`${n.candidates.length} eligible`, "info"), P(`${n.protected.length} protected skipped`, "success"), P(`${n.versioned.length} versioned skipped`, "neutral"), P(`${n.invalid} invalid`, n.invalid > 0 ? "warning" : "neutral")), r.append(l), n.warnings.length > 0)
        r.append(U("warning", n.warnings.join(" | "), N));
      if (n.candidates.length === 0)
        return r.append(e("p", "muted-copy", "No eligible purge candidates matched.")), r;
      let m = e("div", "section-actions");
      m.append(R({
        className: "btn btn-ghost btn-sm",
        label: "Select all",
        onClick: () => {
          Y = new Set(n.candidates.map((s) => s.upload_id)), b();
        }
      }), R({
        className: "btn btn-ghost btn-sm",
        label: "Clear selection",
        onClick: () => {
          Y = new Set, ge = !1, b();
        }
      })), r.append(m);
      let p = e("ul", "object-list");
      for (let s of n.candidates) {
        let g = e("li", "object-item"), d = e("label", "checkbox-label"), v = document.createElement("input");
        v.type = "checkbox", v.checked = Y.has(s.upload_id), v.disabled = le, v.addEventListener("change", () => {
          if (v.checked)
            Y.add(s.upload_id);
          else
            Y.delete(s.upload_id);
          b();
        });
        let h = s.record.title || s.record.slug || s.record.key || s.upload_id, C = `${s.upload_id} · ${ye(s.record.time)} · ${A(s.record.total_bytes ?? s.record.bytes)}`, k = e("div", "object-info");
        k.append(e("span", void 0, h), e("span", "row-subtext mono", C)), d.append(v, k), g.append(d), p.append(g);
      }
      r.append(p);
      let o = Y.size;
      if (!ge)
        r.append(R({
          className: "btn btn-danger",
          icon: Ee,
          label: `Purge selected (${o})`,
          disabled: o === 0 || le,
          onClick: () => {
            ge = !0, b();
          }
        }));
      else {
        let s = e("div", "subcard subcard--danger");
        s.append(e("p", void 0, `Permanently delete ${o} selected upload${o === 1 ? "" : "s"}? This cannot be undone.`));
        let g = e("div", "modal-actions");
        g.append(R({
          className: "btn btn-secondary btn-sm",
          label: "Cancel",
          disabled: le,
          onClick: () => {
            ge = !1, b();
          }
        }), R({
          className: "btn btn-danger btn-sm",
          icon: Ee,
          label: le ? "Purging…" : `Confirm purge (${o})`,
          disabled: le || o === 0,
          onClick: () => {
            yn();
          }
        })), s.append(g), r.append(s);
      }
      return r;
    }
    function Nn(n) {
      let r = e("div", "subcard");
      r.append(e("h3", "subcard-title", "Purge results"));
      let l = e("ul", "object-list");
      for (let m of n.items) {
        let p = e("li", "object-item"), o = m.deleted ? P("Deleted", "success") : m.protected ? P("Protected skipped", "warning") : m.versioned ? P("Versioned skipped", "neutral") : P("Failed", "danger");
        if (p.append(e("span", "mono", m.upload_id), o), m.error)
          p.append(e("span", "muted-copy", m.error));
        l.append(p);
      }
      return r.append(l), r;
    }
    function Bn() {
      let n = e("section", "view-section");
      n.append(e("h1", "section-title", "Connect"));
      let r = window.location.origin;
      if (_) {
        let z = e("div", "card");
        z.append(e("h2", "card-title", "Server capabilities & limits"));
        let Te = e("dl", "kv-grid"), j = [
          ["Server version", _.server_version],
          ["API version", _.api_version],
          ["Upload formats", _.upload_formats.join(", ")],
          ["Marker versions", _.marker_versions.join(", ")],
          ["Document limit", A(_.limits.document_bytes)],
          ["Collection file limit", A(_.limits.collection_file_bytes)],
          ["Collection total limit", A(_.limits.collection_total_bytes)]
        ];
        if (_.document_bundle) {
          let J = _.document_bundle;
          j.push(["Max items per upload", String(J.max_items)], ["Max total page bytes", A(J.max_total_page_bytes)], ["Max generated page bytes", A(J.max_generated_page_bytes)], ["Max asset bytes", A(J.max_asset_bytes)], ["Max total asset bytes", A(J.max_total_asset_bytes)], ["Max metadata bytes", A(J.max_metadata_bytes)], ["Max request bytes", A(J.max_request_bytes)]);
        }
        for (let [J, M] of j)
          Te.append(e("dt", void 0, J), e("dd", "mono", M));
        z.append(Te), n.append(z);
      }
      let l = an(r), m = e("div", "card"), p = e("div", "section-header");
      p.append(e("h2", "card-title", "CLI configuration"), _e(() => l, "Copy TOML", "Copied", "btn btn-secondary btn-sm")), m.append(p, e("p", "muted-copy", "Add this profile to ~/.config/airplan/config.toml:"));
      let o = e("pre", "code-block");
      o.append(e("code", void 0, l)), m.append(o), n.append(m);
      let s = Rt(r), g = on(r), d = e("div", "card"), v = e("div", "section-header");
      v.append(e("h2", "card-title", "MCP Streamable HTTP"), _e(() => s, "Copy MCP URL", "Copied", "btn btn-secondary btn-sm")), d.append(v, e("p", "muted-copy", "Connect remote agents using Streamable HTTP with an Authorization: Bearer <YOUR_API_TOKEN> header."));
      let h = e("div", "code-inline-row");
      h.append(W(Kt), e("code", "mono", s)), d.append(h);
      let C = e("div", "code-header-row");
      C.append(e("span", "field-label", "Example client configuration"), _e(() => g, "Copy JSON", "Copied", "btn btn-ghost btn-sm"));
      let k = e("pre", "code-block");
      k.append(e("code", void 0, g)), d.append(C, k), n.append(d);
      let w = e("div", "card");
      w.append(e("h2", "card-title", "OpenAPI specification"), e("p", "muted-copy", "Inspect the embedded OpenAPI 3.0.3 schema served by this instance."));
      let L = `${r.replace(/\/+$/, "")}/openapi.yaml`, Z = ae(L, "Open /openapi.yaml", "btn btn-secondary btn-sm", he);
      if (Z)
        w.append(Z);
      return n.append(w), n;
    }
    function ve(n, r, l, m, p = "text") {
      let o = e("label", "field");
      o.append(e("span", "field-label", n));
      let s = document.createElement("input");
      return s.type = p, s.className = "input", s.value = r, s.placeholder = l, s.addEventListener("input", () => m(s.value)), o.append(s), o;
    }
    document.addEventListener("keydown", (n) => {
      if (n.key !== "Escape")
        return;
      if (V !== null && !ee) {
        V = null, b();
        return;
      }
      if (H !== null)
        ht();
    }), pn();
  }
  Wn();
})();
