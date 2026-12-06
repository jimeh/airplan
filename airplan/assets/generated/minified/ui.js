(() => {
  var ot = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.122.392a1.75 1.75 0 0 1 1.756 0l5.003 2.902c.83.481.83 1.68 0 2.162L8.878 8.358a1.75 1.75 0 0 1-1.756 0L2.119 5.456a1.251 1.251 0 0 1 0-2.162ZM8.125 1.69a.248.248 0 0 0-.25 0l-4.63 2.685 4.63 2.685a.248.248 0 0 0 .25 0l4.63-2.685ZM1.601 7.789a.75.75 0 0 1 1.025-.273l5.249 3.044a.248.248 0 0 0 .25 0l5.249-3.044a.75.75 0 0 1 .752 1.298l-5.248 3.044a1.75 1.75 0 0 1-1.756 0L1.874 8.814A.75.75 0 0 1 1.6 7.789Zm0 3.5a.75.75 0 0 1 1.025-.273l5.249 3.044a.248.248 0 0 0 .25 0l5.249-3.044a.75.75 0 0 1 .752 1.298l-5.248 3.044a1.75 1.75 0 0 1-1.756 0l-5.248-3.044a.75.75 0 0 1-.273-1.025Z"/></svg>';
  var rt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>', wt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M4 8H2.5a1 1 0 0 0-1 1v5.25a.75.75 0 0 1-1.5 0V9a2.5 2.5 0 0 1 2.5-2.5H4V5.133a1.75 1.75 0 0 1 1.533-1.737l2.831-.353.76-.913c.332-.4.825-.63 1.344-.63h.782c.966 0 1.75.784 1.75 1.75V4h2.25a.75.75 0 0 1 0 1.5H13v4h2.25a.75.75 0 0 1 0 1.5H13v.75a1.75 1.75 0 0 1-1.75 1.75h-.782c-.519 0-1.012-.23-1.344-.63l-.761-.912-2.83-.354A1.75 1.75 0 0 1 4 9.867Zm6.276-4.91-.95 1.14a.753.753 0 0 1-.483.265l-3.124.39a.25.25 0 0 0-.219.248v4.734c0 .126.094.233.219.249l3.124.39a.752.752 0 0 1 .483.264l.95 1.14a.25.25 0 0 0 .192.09h.782a.25.25 0 0 0 .25-.25v-8.5a.25.25 0 0 0-.25-.25h-.782a.25.25 0 0 0-.192.09Z"/></svg>', xt = '<svg class="icon icon-check" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>', kt = '<svg class="icon icon-copy" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"/><path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"/></svg>', _e = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M11 1.75V3h2.25a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1 0-1.5H5V1.75C5 .784 5.784 0 6.75 0h2.5C10.216 0 11 .784 11 1.75ZM4.496 6.675l.66 6.6a.25.25 0 0 0 .249.225h5.19a.25.25 0 0 0 .249-.225l.66-6.6a.75.75 0 0 1 1.492.149l-.66 6.6A1.748 1.748 0 0 1 10.595 15h-5.19a1.75 1.75 0 0 1-1.741-1.575l-.66-6.6a.75.75 0 1 1 1.492-.15ZM6.5 1.75V3h3V1.75a.25.25 0 0 0-.25-.25h-2.5a.25.25 0 0 0-.25.25Z"/></svg>';
  var Te = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/><path d="M7.25 7.689V2a.75.75 0 0 1 1.5 0v5.689l1.97-1.969a.749.749 0 1 1 1.06 1.06l-3.25 3.25a.749.749 0 0 1-1.06 0L4.22 6.78a.749.749 0 1 1 1.06-1.06l1.97 1.969Z"/></svg>', Ct = '<svg class="icon icon-x" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>', _t = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2 1.75C2 .784 2.784 0 3.75 0h6.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Zm6.75.062V4.25c0 .138.112.25.25.25h2.688l-.011-.013-2.914-2.914-.013-.011Z"/></svg>', Ue = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"/></svg>', it = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M10.5 0a5.499 5.499 0 1 1-1.288 10.848l-.932.932a.749.749 0 0 1-.53.22H7v.75a.749.749 0 0 1-.22.53l-.5.5a.749.749 0 0 1-.53.22H5v.75a.749.749 0 0 1-.22.53l-.5.5a.749.749 0 0 1-.53.22h-2A1.75 1.75 0 0 1 0 14.25v-2c0-.199.079-.389.22-.53l4.932-4.932A5.5 5.5 0 0 1 10.5 0Zm-4 5.5c-.001.431.069.86.205 1.269a.75.75 0 0 1-.181.768L1.5 12.56v1.69c0 .138.112.25.25.25h1.69l.06-.06v-1.19a.75.75 0 0 1 .75-.75h1.19l.06-.06v-1.19a.75.75 0 0 1 .75-.75h1.19l1.023-1.025a.75.75 0 0 1 .768-.18A4 4 0 1 0 6.5 5.5ZM11 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"/></svg>', me = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1Z"/></svg>';
  var St = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.75 2a.75.75 0 0 1 .75.75V7h4.25a.75.75 0 0 1 0 1.5H8.5v4.25a.75.75 0 0 1-1.5 0V8.5H2.75a.75.75 0 0 1 0-1.5H7V2.75A.75.75 0 0 1 7.75 2Z"/></svg>', Pt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M4 4a4 4 0 0 1 8 0v2h.25c.966 0 1.75.784 1.75 1.75v5.5A1.75 1.75 0 0 1 12.25 15h-8.5A1.75 1.75 0 0 1 2 13.25v-5.5C2 6.784 2.784 6 3.75 6H4Zm8.25 3.5h-8.5a.25.25 0 0 0-.25.25v5.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-5.5a.25.25 0 0 0-.25-.25ZM10.5 6V4a2.5 2.5 0 1 0-5 0v2Z"/></svg>';
  var at = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M10.68 11.74a6 6 0 0 1-7.922-8.982 6 6 0 0 1 8.982 7.922l3.04 3.04a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215ZM11.5 7a4.499 4.499 0 1 0-8.997 0A4.499 4.499 0 0 0 11.5 7Z"/></svg>';
  var je = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.467.133a1.748 1.748 0 0 1 1.066 0l5.25 1.68A1.75 1.75 0 0 1 15 3.48V7c0 1.566-.32 3.182-1.303 4.682-.983 1.498-2.585 2.813-5.032 3.855a1.697 1.697 0 0 1-1.33 0c-2.447-1.042-4.049-2.357-5.032-3.855C1.32 10.182 1 8.566 1 7V3.48a1.75 1.75 0 0 1 1.217-1.667Zm.61 1.429a.25.25 0 0 0-.153 0l-5.25 1.68a.25.25 0 0 0-.174.238V7c0 1.358.275 2.666 1.057 3.86.784 1.194 2.121 2.34 4.366 3.297a.196.196 0 0 0 .154 0c2.245-.956 3.582-2.104 4.366-3.298C13.225 9.666 13.5 8.36 13.5 7V3.48a.251.251 0 0 0-.174-.237l-5.25-1.68ZM8.75 4.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 1.5 0ZM9 10.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"/></svg>', Mt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2 2.75C2 1.784 2.784 1 3.75 1h2.5a.75.75 0 0 1 0 1.5h-2.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h2.5a.75.75 0 0 1 0 1.5h-2.5A1.75 1.75 0 0 1 2 13.25Zm10.44 4.5-1.97-1.97a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l1.97-1.97H6.75a.75.75 0 0 1 0-1.5Z"/></svg>';
  var Ge = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M1.705 8.005a.75.75 0 0 1 .834.656 5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.487 5.487 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 0 8 2.5Z"/></svg>', It = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 2.75C0 1.784.784 1 1.75 1h12.5c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0 1 14.25 15H1.75A1.75 1.75 0 0 1 0 13.25Zm1.75-.25a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V2.75a.25.25 0 0 0-.25-.25ZM7.25 8a.749.749 0 0 1-.22.53l-2.25 2.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734L5.44 8 3.72 6.28a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215l2.25 2.25c.141.14.22.331.22.53Zm1.5 1.5h3a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1 0-1.5Z"/></svg>', Lt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M9.598 1.591a.749.749 0 0 1 .785-.175 7.001 7.001 0 1 1-8.967 8.967.75.75 0 0 1 .961-.96 5.5 5.5 0 0 0 7.046-7.046.75.75 0 0 1 .175-.786Zm1.616 1.945a7 7 0 0 1-7.678 7.678 5.499 5.499 0 1 0 7.678-7.678Z"/></svg>', Rt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M8 12a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm0-1.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm5.657-8.157a.75.75 0 0 1 0 1.061l-1.061 1.06a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l1.06-1.06a.75.75 0 0 1 1.06 0Zm-9.193 9.193a.75.75 0 0 1 0 1.06l-1.06 1.061a.75.75 0 1 1-1.061-1.06l1.06-1.061a.75.75 0 0 1 1.061 0ZM8 0a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0V.75A.75.75 0 0 1 8 0ZM3 8a.75.75 0 0 1-.75.75H.75a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 3 8Zm13 0a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 16 8Zm-8 5a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 8 13Zm3.536-1.464a.75.75 0 0 1 1.06 0l1.061 1.06a.75.75 0 0 1-1.06 1.061l-1.061-1.06a.75.75 0 0 1 0-1.061ZM2.343 2.343a.75.75 0 0 1 1.061 0l1.06 1.061a.751.751 0 0 1-.018 1.042.751.751 0 0 1-1.042.018l-1.06-1.06a.75.75 0 0 1 0-1.06Z"/></svg>';
  var Tt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M14.25 1c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0 1 14.25 12h-3.727c.099 1.041.52 1.872 1.292 2.757A.752.752 0 0 1 11.25 16h-6.5a.75.75 0 0 1-.565-1.243c.772-.885 1.192-1.716 1.292-2.757H1.75A1.75 1.75 0 0 1 0 10.25v-7.5C0 1.784.784 1 1.75 1ZM1.75 2.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25ZM9.018 12H6.982a5.72 5.72 0 0 1-.765 2.5h3.566a5.72 5.72 0 0 1-.765-2.5Z"/></svg>';
  var Ut = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M5.5 4v2h7A1.5 1.5 0 0 1 14 7.5v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-6A1.5 1.5 0 0 1 3.499 6H4V4a4 4 0 0 1 7.371-2.154.75.75 0 0 1-1.264.808A2.5 2.5 0 0 0 5.5 4Zm-2 3.5v6h9v-6h-9Z"/></svg>', Se = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/><path d="M11.78 4.72a.749.749 0 1 1-1.06 1.06L8.75 3.811V9.5a.75.75 0 0 1-1.5 0V3.811L5.28 5.78a.749.749 0 1 1-1.06-1.06l3.25-3.25a.749.749 0 0 1 1.06 0l3.25 3.25Z"/></svg>', G = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"/></svg>';

  var co = /^[a-z2-7]{26}$/;
  function po(e) {
    return e !== void 0 && Number.isInteger(e) && e >= 1 && e <= 7;
  }
  function Zt(e) {
    let n = e.split("/");
    for (let r = n.length - 1;r >= 0; r -= 1)
      if (co.test(n[r]))
        return `${n.slice(0, r + 1).join("/")}/`;
    return "";
  }
  function uo(e) {
    let n = Zt(e);
    if (!n)
      return "";
    let r = n.slice(0, -1), i = r.lastIndexOf("/");
    return i >= 0 ? r.slice(i + 1) : r;
  }
  function Nt(e) {
    if (e.marker_key)
      return e.marker_key;
    let n = Zt(e.key);
    if (!n)
      return "";
    if (e.kind === "collection")
      return `${n}.airplan-collection.json`;
    return `${n}.airplan.json`;
  }
  function Ee(e) {
    let n = Nt(e);
    if (e.bucket && n && (e.type !== "upload" || po(e.marker_version)))
      return `managed\x00${e.bucket}\x00${n}`;
    return `legacy\x00${e.key}`;
  }
  function Ve(e) {
    return JSON.stringify([e.profile ?? "", e.bucket ?? "", e.revision_chain_id ?? ""]);
  }
  function Et(e) {
    return Boolean(e.revision_chain_id) && (e.revision ?? 0) > 0 && (e.latest_revision ?? 0) >= (e.revision ?? 0);
  }
  function st(e) {
    return Boolean(e) && e !== "0001-01-01T00:00:00Z";
  }
  function fo(e) {
    delete e.protected, delete e.protected_at, delete e.protect_reason;
  }
  function $t(e) {
    let n = new Map, r = new Map, i = new Map;
    for (let k = 0;k < e.length; k += 1) {
      let C = e[k];
      switch (C.type) {
        case "upload":
        case "upgrade":
        case "link": {
          let g = Ve(C);
          if ((C.revision ?? 0) > 0 && i.get(g)?.has(C.revision))
            continue;
          let P = { ...C };
          if (fo(P), (P.type === "upgrade" || P.type === "link") && st(P.created_at))
            P.time = P.created_at;
          let N = Ee(P), he = k;
          if (P.type === "upgrade" || P.type === "link") {
            let ye = n.get(N);
            if (ye)
              he = ye.order;
          }
          n.set(N, { record: P, order: he });
          break;
        }
        case "delete": {
          if (C.revision_chain_id && (C.revision ?? 0) > 0) {
            let g = Ve(C), P = i.get(g);
            if (!P)
              P = new Set, i.set(g, P);
            P.add(C.revision);
          }
          if (C.marker_key && C.bucket) {
            let g = Ee(C);
            n.delete(g), r.delete(g);
            break;
          }
          for (let [g, P] of n.entries())
            if (P.record.key === C.key)
              n.delete(g), r.delete(g);
          break;
        }
        case "protect": {
          r.set(Ee(C), {
            at: C.time,
            reason: C.protect_reason ?? ""
          });
          break;
        }
        case "unprotect": {
          r.delete(Ee(C));
          break;
        }
      }
    }
    let c = Array.from(n.values()).sort((k, C) => k.order - C.order), f = new Map;
    for (let k of c)
      if (Et(k.record)) {
        let C = Ve(k.record), g = k.record.latest_revision ?? 0;
        if (g > (f.get(C) ?? 0))
          f.set(C, g);
      }
    for (let [k, C] of f.entries()) {
      let g = C, P = i.get(k);
      while (g > 0 && P?.has(g))
        g -= 1;
      f.set(k, g);
    }
    let M = [];
    for (let k of c) {
      let C = { ...k.record };
      if (Et(C)) {
        let P = f.get(Ve(C)) ?? 0;
        if (P > 0)
          C.latest_revision = P;
        else
          delete C.latest_revision;
      }
      let g = r.get(Ee(C));
      if (g) {
        if (C.protected = !0, st(g.at))
          C.protected_at = g.at;
        if (g.reason)
          C.protect_reason = g.reason;
      }
      M.push(C);
    }
    return M;
  }
  function Ae(e, n) {
    if (e) {
      let r = e.lastIndexOf("/");
      if (r > 0)
        return e.slice(0, r);
    }
    return n;
  }
  function lt(e) {
    let n = e.replace(/\/+$/, ""), r = n.lastIndexOf("/");
    return r >= 0 ? n.slice(r + 1) : n;
  }
  function Ot(e) {
    let n = Nt(e), r = uo(n || e.key) || e.key, i = Ae(n, e.url || e.key), c = e.kind ?? (e.marker_version === void 0 || e.marker_version === 0 ? "document" : void 0), f = c === "collection" ? "" : e.slug ?? "", M = e.title || f || lt(e.key) || r;
    return {
      source: "manifest",
      id: r,
      kind: c,
      title: M,
      slug: f,
      key: e.key,
      markerKey: n,
      url: e.url ?? "",
      target: i || e.url || e.key,
      bytes: e.total_bytes ?? e.bytes ?? 0,
      objects: e.objects,
      time: e.time,
      protected: Boolean(e.protected),
      protectReason: e.protect_reason,
      conflict: !1,
      format: e.format,
      revisionChainID: e.revision_chain_id,
      revision: e.revision,
      latestRevision: e.latest_revision,
      manifestRecord: e
    };
  }
  function Ft(e) {
    let n = e.key ?? "", r = e.slug ?? "", i = r || (n ? lt(n) : "") || e.id, c = Ae(e.marker_key, e.url || n || e.id);
    return {
      source: "storage",
      id: e.id,
      kind: e.kind,
      title: i,
      slug: r,
      key: n,
      markerKey: e.marker_key,
      url: e.url ?? "",
      target: c,
      bytes: e.bytes,
      objects: e.objects,
      time: e.last_modified,
      protected: e.protected,
      conflict: e.conflict,
      remoteUpload: e
    };
  }
  function jt(e, n) {
    let r = (n.query ?? "").trim().toLowerCase(), i = n.kind ?? "all", c = Boolean(n.protectedOnly);
    return e.filter((f) => {
      if (i !== "all" && f.kind !== i)
        return !1;
      if (c && !f.protected)
        return !1;
      if (!r)
        return !0;
      return [f.title, f.slug, f.key, f.url, f.id, f.markerKey].join(`
`).toLowerCase().includes(r);
    });
  }
  function He(e, n) {
    let r = Date.parse(e), i = Date.parse(n), c = Number.isFinite(r), f = Number.isFinite(i);
    if (c && f && r !== i)
      return i - r;
    if (c !== f)
      return c ? -1 : 1;
    return n.localeCompare(e);
  }
  function Gt(e, n) {
    let r = [...e];
    return r.sort((i, c) => {
      switch (n) {
        case "newest": {
          let f = He(i.time, c.time);
          return f !== 0 ? f : i.markerKey.localeCompare(c.markerKey);
        }
        case "oldest": {
          let f = He(c.time, i.time);
          return f !== 0 ? f : i.markerKey.localeCompare(c.markerKey);
        }
        case "size": {
          if (c.bytes !== i.bytes)
            return c.bytes - i.bytes;
          return He(i.time, c.time);
        }
        case "title": {
          let f = i.title.localeCompare(c.title, void 0, { sensitivity: "base" });
          return f !== 0 ? f : He(i.time, c.time);
        }
      }
    }), r;
  }
  function D(e) {
    if (e === void 0 || e === null || !Number.isFinite(e) || e < 0)
      return "—";
    if (e === 0)
      return "0 B";
    let n = ["B", "KiB", "MiB", "GiB", "TiB"], r = e, i = 0;
    while (r >= 1024 && i < n.length - 1)
      r /= 1024, i += 1;
    if (i === 0)
      return `${Math.round(r)} B`;
    return `${r >= 100 ? r.toFixed(0) : r >= 10 ? r.toFixed(1) : r.toFixed(2)} ${n[i]}`;
  }
  function ge(e) {
    if (!st(e))
      return "—";
    let n = Date.parse(e);
    if (!Number.isFinite(n))
      return e;
    let r = new Date(n), i = (c) => String(c).padStart(2, "0");
    return `${r.getUTCFullYear()}-${i(r.getUTCMonth() + 1)}-${i(r.getUTCDate())} ${i(r.getUTCHours())}:${i(r.getUTCMinutes())} UTC`;
  }
  function le(e) {
    if (!e)
      return null;
    try {
      let n = new URL(e);
      if (n.protocol !== "http:" && n.protocol !== "https:")
        return null;
      return n.href;
    } catch {
      return null;
    }
  }
  function te(e, n = "airplan-download") {
    if (!e)
      return n;
    let i = Array.from(e).filter((f) => {
      let M = f.codePointAt(0) ?? 0;
      return M >= 32 && M !== 127;
    }).join("").split(/[/\\]+/).filter(Boolean), c = i[i.length - 1] ?? "";
    if (!c || c === "." || c === "..")
      return n;
    return c;
  }
  function mo(e) {
    if (!e)
      return null;
    let n = e.match(/;\s*filename\*\s*=\s*(?:UTF-8|utf-8)''([^;\r\n]+)/);
    if (n)
      try {
        return decodeURIComponent(n[1].trim().replace(/^"(.*)"$/, "$1"));
      } catch {}
    let r = e.match(/;\s*filename\s*=\s*"((?:\\.|[^"\\])*)"/);
    if (r)
      return r[1].replace(/\\(.)/g, "$1");
    let i = e.match(/;\s*filename\s*=\s*([^;\r\n]+)/);
    if (i)
      return i[1].trim();
    return null;
  }
  function Vt(e) {
    let n = e.replace(/\/+$/, "");
    return [
      "[profiles.server]",
      'backend = "airplan"',
      `api_url = ${JSON.stringify(n)}`,
      'api_token = "<YOUR_API_TOKEN>"'
    ].join(`
`);
  }
  function ct(e) {
    return `${e.replace(/\/+$/, "")}/mcp`;
  }
  function Ht(e) {
    return JSON.stringify({
      mcpServers: {
        airplan: {
          type: "http",
          url: ct(e),
          headers: {
            Authorization: "Bearer <YOUR_API_TOKEN>"
          }
        }
      }
    }, null, 2);
  }

  class be extends Error {
    status;
    problem;
    constructor(e, n, r) {
      super(e);
      this.name = "AirplanAPIError", this.status = n, this.problem = r;
    }
  }
  function z(e) {
    if (e instanceof be) {
      if (e.problem) {
        let n = [];
        if (e.problem.title)
          n.push(e.problem.title);
        if (e.problem.detail)
          n.push(e.problem.detail);
        if (e.problem.protect_reason)
          n.push(`Reason: ${e.problem.protect_reason}`);
        if (n.length > 0)
          return n.join(" — ");
        return `${e.problem.code} (HTTP ${e.status})`;
      }
      return e.message;
    }
    if (e instanceof Error)
      return e.message;
    return "Request failed";
  }
  function go(e) {
    if (!e || typeof e !== "object")
      return !1;
    let n = e;
    return typeof n.code === "string" && typeof n.title === "string" && typeof n.status === "number";
  }

  class dt {
    token = null;
    authGeneration = 0;
    baseUrl;
    fetchImpl;
    onUnauthorized;
    constructor(e = {}) {
      this.baseUrl = (e.baseUrl ?? "").replace(/\/+$/, ""), this.fetchImpl = e.fetchImpl ?? ((n, r) => globalThis.fetch(n, r)), this.onUnauthorized = e.onUnauthorized;
    }
    setToken(e) {
      this.authGeneration += 1;
      let n = e?.trim() ?? "";
      this.token = n.length > 0 ? n : null;
    }
    clearToken() {
      this.authGeneration += 1, this.token = null;
    }
    hasToken() {
      return this.token !== null;
    }
    async request(e, n = {}, r = "application/json, application/problem+json", i = !0) {
      let c = this.authGeneration, f = new Headers(n.headers);
      if (!f.has("Accept"))
        f.set("Accept", r);
      if (this.token !== null)
        f.set("Authorization", `Bearer ${this.token}`);
      let M = await this.fetchImpl(`${this.baseUrl}${e}`, {
        ...n,
        headers: f,
        credentials: "same-origin"
      });
      if (!M.ok) {
        let k, C = `HTTP ${M.status}${M.statusText ? ` ${M.statusText}` : ""}`;
        if ((M.headers.get("Content-Type") ?? "").includes("json"))
          try {
            let P = await M.json();
            if (go(P))
              k = P, C = P.detail || P.title || C;
          } catch {}
        else
          try {
            let P = (await M.text()).trim();
            if (P)
              C = P.slice(0, 200);
          } catch {}
        if (M.status === 401 && c === this.authGeneration) {
          if (this.clearToken(), i)
            this.onUnauthorized?.();
        }
        throw new be(C, M.status, k);
      }
      return M;
    }
    async requestJSON(e, n = {}, r = !0) {
      return await (await this.request(e, n, "application/json, application/problem+json", r)).json();
    }
    postJSON(e, n) {
      return this.requestJSON(e, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(n)
      });
    }
    capabilities(e = !0) {
      return this.requestJSON("/api/v1/capabilities", { method: "GET" }, e);
    }
    listManifest() {
      return this.requestJSON("/api/v1/uploads", { method: "GET" });
    }
    listStorage() {
      return this.requestJSON("/api/v1/storage/uploads", { method: "GET" });
    }
    inspect(e) {
      let n = { url_or_key: e };
      return this.postJSON("/api/v1/uploads/inspect", n);
    }
    async getUpload(e) {
      let n = await this.request("/api/v1/uploads/get", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(e)
      }, "application/octet-stream, application/problem+json, */*"), r = await n.blob(), i = n.headers.get("Content-Type") ?? "application/octet-stream", c = n.headers.get("X-Airplan-Object-Key") ?? "", f = mo(n.headers.get("Content-Disposition")), M = te(f ?? (c ? lt(c) : void 0));
      return { blob: r, filename: M, contentType: i, objectKey: c };
    }
    protect(e, n) {
      let r = { url_or_key: e };
      if (n && n.length > 0)
        r.reason = n;
      return this.postJSON("/api/v1/uploads/protect", r);
    }
    unprotect(e) {
      let n = { url_or_key: e };
      return this.postJSON("/api/v1/uploads/unprotect", n);
    }
    deleteUpload(e, n = !1) {
      let r = { url_or_key: e, force: n };
      return this.postJSON("/api/v1/uploads/delete", r);
    }
    uploadDocument(e, n) {
      let r = [
        {
          name: "metadata",
          contentType: "application/json",
          body: JSON.stringify(e)
        }
      ];
      if (typeof Blob < "u" && n instanceof Blob) {
        let c = n instanceof File ? n.name || e.name : e.name, f = te(c, "document.md");
        r.push({
          name: "document",
          filename: f,
          contentType: n.type || "application/octet-stream",
          body: n
        });
      } else {
        let c = n;
        r.push({
          name: "document",
          filename: te(c.filename, "document.md"),
          contentType: c.contentType ?? "text/plain; charset=utf-8",
          body: c.content
        });
      }
      let i = Bt(r);
      return this.requestJSON("/api/v1/uploads/documents", {
        method: "POST",
        headers: { "Content-Type": i.contentType },
        body: i.body
      });
    }
    uploadCollection(e, n) {
      let r = [
        {
          name: "metadata",
          contentType: "application/json",
          body: JSON.stringify(e)
        }
      ];
      for (let c of n)
        r.push({
          name: "files",
          filename: te(c.name, "file"),
          contentType: c.type || "application/octet-stream",
          body: c
        });
      let i = Bt(r);
      return this.requestJSON("/api/v1/uploads/collections", {
        method: "POST",
        headers: { "Content-Type": i.contentType },
        body: i.body
      });
    }
    sync(e) {
      return this.postJSON("/api/v1/sync", e);
    }
    previewPurge(e) {
      return this.postJSON("/api/v1/purge/preview", e);
    }
    executePurge(e) {
      return this.postJSON("/api/v1/purge", e);
    }
  }
  function bo() {
    let e = new Uint8Array(16);
    if (typeof globalThis.crypto?.getRandomValues === "function")
      globalThis.crypto.getRandomValues(e);
    else
      for (let r = 0;r < e.length; r += 1)
        e[r] = Math.floor(Math.random() * 256);
    let n = "";
    for (let r of e)
      n += r.toString(16).padStart(2, "0");
    return `----airplan-${n}`;
  }
  function Kt(e, n) {
    let r = "";
    for (let c = 0;c < e.length; c += 1) {
      let f = e.charCodeAt(c);
      if (f >= 32 && f !== 127)
        r += e[c];
    }
    let i = r.trim();
    return i.length > 0 ? i : n;
  }
  function At(e) {
    return Kt(e, "").replaceAll("\\", "\\\\").replaceAll('"', "\\\"");
  }
  function Bt(e) {
    let n = bo(), r = [];
    for (let c of e) {
      let M = `Content-Disposition: form-data; name="${At(c.name) || "part"}"`;
      if (c.filename !== void 0) {
        let g = At(te(c.filename, "file"));
        M += `; filename="${g}"`;
      }
      let k = c.contentType ?? (typeof Blob < "u" && c.body instanceof Blob && c.body.type ? c.body.type : "application/octet-stream"), C = Kt(k, "application/octet-stream");
      if (r.push(`--${n}\r
${M}\r
Content-Type: ${C}\r
\r
`), c.body instanceof Uint8Array)
        r.push(new Uint8Array(c.body));
      else
        r.push(c.body);
      r.push(`\r
`);
    }
    r.push(`--${n}--\r
`);
    let i = `multipart/form-data; boundary=${n}`;
    return {
      body: new Blob(r, { type: i }),
      contentType: i,
      boundary: n
    };
  }
  function qt() {
    return { sessionGeneration: 0, inspectionGeneration: 0 };
  }
  function Ke(e) {
    return e.sessionGeneration += 1, e.inspectionGeneration += 1, e.sessionGeneration;
  }
  function zt(e) {
    return e.inspectionGeneration += 1, {
      session: e.sessionGeneration,
      inspection: e.inspectionGeneration
    };
  }
  function B(e, n, r) {
    return r !== "signed-out" && e.sessionGeneration === n;
  }
  function ne(e, n, r, i) {
    return B(e, n, i) && e.inspectionGeneration === r;
  }
  function Jt() {
    return {
      targetItem: null,
      loading: !1,
      error: "",
      data: null,
      notice: "",
      protectBusy: !1,
      downloadingKey: null
    };
  }
  function Wt(e, n, r) {
    let i = zt(n);
    return e.targetItem = r, e.loading = !0, e.error = "", e.data = null, e.notice = "", e.protectBusy = !1, e.downloadingKey = null, i;
  }
  function qe(e, n) {
    zt(n), e.targetItem = null, e.loading = !1, e.error = "", e.data = null, e.notice = "", e.protectBusy = !1, e.downloadingKey = null;
  }
  function Yt(e, n, r, i, c, f) {
    if (!ne(n, r, i, c))
      return !1;
    return e.data = f, !0;
  }
  function Xt(e, n, r, i, c, f) {
    if (!ne(n, r, i, c))
      return !1;
    return e.error = f, !0;
  }
  function Qt(e, n, r, i, c) {
    if (!ne(n, r, i, c))
      return !1;
    return e.loading = !1, !0;
  }
  function en(e, n, r, i, c, f, M) {
    if (!ne(n, r, i, c))
      return !1;
    return e.notice = f, e.data = M, !0;
  }
  function tn(e, n, r, i, c, f) {
    if (!ne(n, r, i, c))
      return !1;
    return e.error = f, !0;
  }
  function nn(e, n, r, i, c) {
    if (!ne(n, r, i, c))
      return !1;
    return e.protectBusy = !1, !0;
  }
  function on(e, n, r, i, c, f) {
    if (!ne(n, r, i, c))
      return !1;
    return e.error = f, !0;
  }
  function rn(e, n, r, i, c) {
    if (!ne(n, r, i, c))
      return !1;
    return e.downloadingKey = null, !0;
  }
  function an(e, n, r, i) {
    return ne(e, n, r, i);
  }
  function Dt() {
    return {
      items: [],
      warnings: [],
      loaded: !1,
      loading: !1,
      error: "",
      requestGen: 0
    };
  }
  function sn() {
    return {
      manifest: Dt(),
      storage: Dt(),
      notice: ""
    };
  }
  function ln(e, n = ["manifest", "storage"]) {
    for (let r of n) {
      let i = e[r];
      i.loaded = !1, i.loading = !1, i.requestGen += 1;
    }
  }
  function cn(e) {
    for (let n of ["manifest", "storage"]) {
      let r = e[n];
      r.items = [], r.warnings = [], r.loaded = !1, r.loading = !1, r.error = "", r.requestGen += 1;
    }
    e.notice = "";
  }
  function dn(e, n) {
    let r = e[n];
    return r.requestGen += 1, r.loading = !0, r.error = "", { requestGen: r.requestGen };
  }
  function pt(e, n, r, i, c, f, M, k) {
    let C = e[r];
    if (!B(n, c, f) || C.requestGen !== i)
      return !1;
    return C.items = M, C.warnings = k, C.loaded = !0, !0;
  }
  function pn(e, n, r, i, c, f, M) {
    let k = e[r];
    if (!B(n, c, f) || k.requestGen !== i)
      return !1;
    return k.error = M, !0;
  }
  function un(e, n, r, i, c, f) {
    let M = e[r];
    if (!B(n, c, f) || M.requestGen !== i)
      return !1;
    return M.loading = !1, !0;
  }
  function fn() {
    return {
      source: "manifest",
      createdBefore: "",
      slug: "",
      all: !1,
      includeVersioned: !1,
      previewBusy: !1,
      executeBusy: !1,
      error: "",
      generation: 0,
      reviewed: null,
      pendingConfirm: null,
      result: null
    };
  }
  function mn(e) {
    e.generation += 1, e.previewBusy = !1, e.executeBusy = !1, e.error = "", e.reviewed = null, e.pendingConfirm = null, e.result = null;
  }
  function gn(e) {
    if (e.pendingConfirm === null)
      return !1;
    return e.pendingConfirm = null, !0;
  }
  function Pe(e) {
    let n = e.reviewed !== null || e.pendingConfirm !== null || e.previewBusy || e.error !== "";
    return e.generation += 1, e.previewBusy = !1, e.reviewed = null, e.pendingConfirm = null, e.error = "", n;
  }
  function bn(e) {
    return e.generation += 1, e.reviewed = null, e.pendingConfirm = null, e.result = null, e.error = "", e.generation;
  }
  function vn(e, n, r, i, c, f, M) {
    if (!B(n, i, c) || e.generation !== r)
      return !1;
    return e.reviewed = {
      preview: f,
      includeVersioned: M,
      selectedIDs: new Set(f.candidates.map((k) => k.upload_id))
    }, e.pendingConfirm = null, !0;
  }
  function hn(e, n, r, i, c, f) {
    if (!B(n, i, c) || e.generation !== r)
      return !1;
    return e.error = f, !0;
  }
  function yn(e, n, r, i, c) {
    if (!B(n, i, c) || e.generation !== r)
      return !1;
    return e.previewBusy = !1, !0;
  }
  function wn(e, n, r) {
    if (!e.reviewed || e.previewBusy || e.executeBusy)
      return;
    if (r)
      e.reviewed.selectedIDs.add(n);
    else
      e.reviewed.selectedIDs.delete(n);
    e.pendingConfirm = null;
  }
  function xn(e) {
    if (!e.reviewed || e.previewBusy || e.executeBusy)
      return;
    e.reviewed.selectedIDs = new Set(e.reviewed.preview.candidates.map((n) => n.upload_id)), e.pendingConfirm = null;
  }
  function kn(e) {
    if (!e.reviewed || e.previewBusy || e.executeBusy)
      return;
    e.reviewed.selectedIDs = new Set, e.pendingConfirm = null;
  }
  function Cn(e) {
    if (!e.reviewed || e.previewBusy || e.executeBusy || e.reviewed.selectedIDs.size === 0)
      return !1;
    return e.pendingConfirm = {
      uploadIDs: Array.from(e.reviewed.selectedIDs),
      includeVersioned: e.reviewed.includeVersioned
    }, !0;
  }
  function _n(e) {
    let n = e.pendingConfirm;
    if (!n || n.uploadIDs.length === 0 || e.previewBusy || e.executeBusy)
      return null;
    return e.generation += 1, e.executeBusy = !0, e.error = "", {
      generation: e.generation,
      plan: {
        uploadIDs: [...n.uploadIDs],
        includeVersioned: n.includeVersioned
      }
    };
  }
  function Sn(e, n, r, i, c, f) {
    if (!B(n, i, c) || e.generation !== r)
      return !1;
    return e.reviewed = null, e.pendingConfirm = null, e.result = f, !0;
  }
  function Pn(e, n, r, i, c, f) {
    if (!B(n, i, c) || e.generation !== r)
      return !1;
    return e.error = f, !0;
  }
  function Mn(e, n, r, i, c) {
    if (!B(n, i, c) || e.generation !== r)
      return !1;
    return e.executeBusy = !1, !0;
  }
  function In(e, n) {
    if (e.inputMode === "write")
      return n.inputMode === "write" && n.content === e.content;
    return n.inputMode === "file" && n.file === e.file;
  }
  function Ln(e, n) {
    if (e.length !== n.length)
      return !1;
    for (let r = 0;r < e.length; r += 1)
      if (e[r] !== n[r])
        return !1;
    return !0;
  }

  var Rn = new Map, vo = new DOMParser, ut = new WeakMap;
  function X(e) {
    let n = Rn.get(e);
    if (!n)
      n = vo.parseFromString(e, "image/svg+xml").documentElement, Rn.set(e, n);
    return document.importNode(n, !0);
  }
  function ft(e) {
    e.replaceChildren();
  }
  function t(e, n, r) {
    let i = document.createElement(e);
    if (n)
      i.className = n;
    if (r !== void 0)
      i.textContent = r;
    return i;
  }
  function U(e) {
    let n = document.createElement("button");
    if (n.type = e.type ?? "button", e.className)
      n.className = e.className;
    if (e.title)
      n.title = e.title;
    if (e.ariaLabel)
      n.setAttribute("aria-label", e.ariaLabel);
    if (e.disabled)
      n.disabled = !0;
    if (e.icon)
      n.append(X(e.icon));
    if (e.label !== void 0) {
      let r = t("span", "btn-label", e.label);
      n.append(r);
    }
    if (e.onClick)
      n.addEventListener("click", e.onClick);
    return n;
  }
  function ve(e, n = "Copy", r = "Copied", i = "btn btn-ghost btn-sm") {
    let c = t("button", i);
    c.type = "button", c.title = n, c.setAttribute("aria-label", n), c.append(X(kt), X(xt), X(Ct));
    let f = t("span", "btn-label", n);
    return c.append(f), c.addEventListener("click", () => {
      ho(c, f, e(), n, r);
    }), c;
  }
  async function ho(e, n, r, i, c) {
    let f = ut.get(e);
    if (f !== void 0)
      window.clearTimeout(f);
    let M = !1;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function")
      try {
        await navigator.clipboard.writeText(r), M = !0;
      } catch {
        M = !1;
      }
    if (e.classList.remove("is-copied", "is-failed"), M)
      e.classList.add("is-copied"), n.textContent = c;
    else
      e.classList.add("is-failed"), n.textContent = "Copy failed";
    let k = window.setTimeout(() => {
      e.classList.remove("is-copied", "is-failed"), n.textContent = i, ut.delete(e);
    }, 1500);
    ut.set(e, k);
  }
  function A(e, n = "neutral", r) {
    let i = t("span", `badge badge--${n}`);
    if (r)
      i.append(X(r));
    return i.append(t("span", void 0, e)), i;
  }
  function Z(e, n, r) {
    let i = t("div", `alert alert--${e}`);
    if (i.setAttribute("role", e === "danger" ? "alert" : "status"), r)
      i.append(X(r));
    let c = t("div", "alert-body", n);
    return i.append(c), i;
  }
  function ie(e, n, r = "btn btn-ghost btn-sm", i) {
    let c = le(e);
    if (!c)
      return null;
    let f = document.createElement("a");
    if (f.href = c, f.target = "_blank", f.rel = "noopener noreferrer", f.className = r, i)
      f.append(X(i));
    return f.append(t("span", void 0, n)), f;
  }
  function Tn(e, n) {
    let r = te(n), i = URL.createObjectURL(e), c = document.createElement("a");
    c.href = i, c.download = r, c.hidden = !0, document.body.append(c), c.click(), c.remove(), window.setTimeout(() => {
      URL.revokeObjectURL(i);
    }, 1000);
  }

  var En = "airplan-ui-mode";
  function yo() {
    try {
      let e = window.localStorage.getItem(En);
      if (e === "light" || e === "dark" || e === "system")
        return e;
    } catch {}
    return "system";
  }
  function wo(e) {
    try {
      window.localStorage.setItem(En, e);
    } catch {}
  }
  function Un(e) {
    document.documentElement.dataset.uiTheme = e;
  }
  function xo() {
    let e = document.getElementById("app");
    if (!e)
      return;
    let n = e, r = yo();
    Un(r);
    let i = "booting", c = "", f = "", M = !1, k = null, C = "uploads", g = qt(), P = "manifest", N = sn(), he = "", ye = "all", ze = !1, Je = "newest", _ = Jt(), J = null, ce = !1, oe = !1, de = "", We = "document", re = "write", Ye = "plan.md", we = "", ae = "", W = null, Be = "", De = "", Ze = "", Ne = "", V = [], $e = "", Oe = "", L = !1, Q = "", pe = null, Xe = !0, Qe = !1, se = !1, Me = "", j = null, y = fn(), ue = t("div", "uploads-results"), O = new dt({
      onUnauthorized: () => {
        mt(), i = "signed-out", c = "", f = "Session unauthorized or token rejected. Enter a bearer token to continue.", w();
      }
    });
    function xe(o = ["manifest", "storage"]) {
      ln(N, o);
    }
    function mt() {
      Ke(g), O.clearToken(), k = null, cn(N), qe(_, g), J = null, ce = !1, oe = !1, de = "", ae = "", W = null, V = [], L = !1, Q = "", pe = null, se = !1, j = null, Me = "", mn(y);
    }
    function An(o) {
      r = o, Un(o), wo(o), w();
    }
    function et() {
      let o = t("div", "mode-toggle");
      o.setAttribute("role", "group"), o.setAttribute("aria-label", "Theme mode");
      let s = [
        { mode: "system", label: "System", icon: Tt },
        { mode: "light", label: "Light", icon: Rt },
        { mode: "dark", label: "Dark", icon: Lt }
      ];
      for (let l of s) {
        let d = r === l.mode, p = U({
          className: d ? "active" : void 0,
          icon: l.icon,
          label: l.label,
          ariaLabel: `${l.label} theme`,
          onClick: () => An(l.mode)
        });
        p.setAttribute("aria-pressed", String(d)), o.append(p);
      }
      return o;
    }
    async function Bn() {
      let o = Ke(g);
      i = "booting", w();
      try {
        let s = await O.capabilities(!1);
        if (g.sessionGeneration !== o)
          return;
        k = s, i = "ambient", w(), await ee(P);
      } catch (s) {
        if (g.sessionGeneration !== o)
          return;
        if (s instanceof be && s.status === 401) {
          i = "signed-out", c = "", f = "", w();
          return;
        }
        i = "signed-out", c = z(s), w();
      }
    }
    async function Dn(o) {
      let s = o.trim();
      if (!s) {
        c = "Enter a bearer token to continue.", w();
        return;
      }
      let l = Ke(g);
      M = !0, c = "", f = "", O.setToken(s), w();
      try {
        let d = await O.capabilities(!1);
        if (g.sessionGeneration !== l)
          return;
        k = d, i = "token", M = !1, C = "uploads", w(), await ee(P);
      } catch (d) {
        if (g.sessionGeneration !== l)
          return;
        if (O.clearToken(), M = !1, i = "signed-out", d instanceof be && d.status === 401)
          c = "Bearer token was rejected by the server.";
        else
          c = z(d);
        w();
      }
    }
    function Zn() {
      mt(), i = "signed-out", f = "Signed out. In-memory token and cached state cleared.", c = "", w();
    }
    async function ee(o) {
      let s = g.sessionGeneration, { requestGen: l } = dn(N, o);
      ke();
      try {
        if (o === "manifest") {
          let d = await O.listManifest(), p = $t(d.records);
          pt(N, g, o, l, s, i, p.map(Ot), d.warnings);
        } else {
          let d = await O.listStorage();
          pt(N, g, o, l, s, i, d.uploads.map(Ft), d.warnings);
        }
      } catch (d) {
        pn(N, g, o, l, s, i, z(d));
      } finally {
        if (un(N, g, o, l, s, i))
          w();
      }
    }
    async function gt(o) {
      let { session: s, inspection: l } = Wt(_, g, o);
      w();
      try {
        let d = await O.inspect(o.target);
        Yt(_, g, s, l, i, d);
      } catch (d) {
        Xt(_, g, s, l, i, z(d));
      } finally {
        if (Qt(_, g, s, l, i))
          w();
      }
    }
    function tt() {
      qe(_, g), w();
    }
    async function Fe(o, s) {
      let { sessionGeneration: l, inspectionGeneration: d } = g;
      _.downloadingKey = o, _.error = "", w();
      try {
        let p = await O.getUpload(s);
        if (!an(g, l, d, i))
          return;
        Tn(p.blob, p.filename);
      } catch (p) {
        on(_, g, l, d, i, z(p));
      } finally {
        if (rn(_, g, l, d, i))
          w();
      }
    }
    async function bt(o, s) {
      if (!_.data)
        return;
      let { sessionGeneration: l, inspectionGeneration: d } = g, p = Ae(_.data.marker_key, _.data.id);
      _.protectBusy = !0, _.error = "", _.notice = "", w();
      try {
        if (o)
          await O.protect(p, s.trim() || void 0);
        else
          await O.unprotect(p);
        if (B(g, l, i))
          xe();
        if (ne(g, l, d, i)) {
          let a = await O.inspect(p);
          en(_, g, l, d, i, o ? "Upload marked as purge-protected." : "Purge protection removed.", a);
        }
        if (B(g, l, i))
          await ee(P);
      } catch (a) {
        tn(_, g, l, d, i, z(a));
      } finally {
        if (nn(_, g, l, d, i))
          w();
      }
    }
    function vt(o) {
      J = o, ce = !1, oe = !1, de = "", w();
    }
    async function Nn() {
      if (!J)
        return;
      let o = g.sessionGeneration, s = J, l = ce;
      oe = !0, de = "", w();
      try {
        if (await O.deleteUpload(s.target, l), !B(g, o, i))
          return;
        if (J = null, ce = !1, _.targetItem && _.targetItem.target === s.target)
          qe(_, g);
        N.notice = `Deleted ${s.label}.`, xe(), await ee(P);
      } catch (d) {
        if (!B(g, o, i))
          return;
        if (d instanceof be && d.problem?.code === "upload_protected")
          J = {
            ...s,
            isProtected: !0,
            protectReason: d.problem.protect_reason ?? s.protectReason
          }, de = z(d);
        else
          de = z(d);
      } finally {
        if (B(g, o, i))
          oe = !1, w();
      }
    }
    async function $n() {
      if (L)
        return;
      if (Q = "", pe = null, re === "file" && !W) {
        Q = "Select a document file to upload.", w();
        return;
      }
      if (re === "write" && ae.length === 0) {
        Q = "Enter document content to publish.", w();
        return;
      }
      let o = {}, s = re === "file" ? W.name : Ye.trim() || "plan.md";
      if (s)
        o.name = s;
      if (re === "write" && we)
        o.format = we;
      if (Be.trim())
        o.title = Be.trim();
      if (De.trim())
        o.slug = De.trim();
      if (Ze.trim())
        o.lang = Ze.trim();
      if (Ne.trim())
        o.repository_url = Ne.trim();
      let l = g.sessionGeneration, d = {
        inputMode: re,
        content: ae,
        file: W
      }, p = re === "file" ? W : {
        filename: s,
        content: ae,
        contentType: we === "html" ? "text/html; charset=utf-8" : we === "md" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8"
      };
      L = !0, w();
      try {
        let a = await O.uploadDocument(o, p);
        if (!B(g, l, i))
          return;
        if (pe = a, In(d, {
          inputMode: re,
          content: ae,
          file: W
        }))
          if (d.inputMode === "write")
            ae = "";
          else
            W = null;
        xe(), await ee(P);
      } catch (a) {
        if (!B(g, l, i))
          return;
        Q = z(a);
      } finally {
        if (B(g, l, i))
          L = !1, w();
      }
    }
    async function On() {
      if (L)
        return;
      if (Q = "", pe = null, V.length === 0) {
        Q = "Select at least one file for the collection.", w();
        return;
      }
      let o = {};
      if ($e.trim())
        o.title = $e.trim();
      if (Oe.trim())
        o.repository_url = Oe.trim();
      let s = g.sessionGeneration, l = [...V];
      L = !0, w();
      try {
        let d = await O.uploadCollection(o, l);
        if (!B(g, s, i))
          return;
        if (pe = d, Ln(l, V))
          V = [];
        xe(), await ee(P);
      } catch (d) {
        if (!B(g, s, i))
          return;
        Q = z(d);
      } finally {
        if (B(g, s, i))
          L = !1, w();
      }
    }
    async function Fn() {
      if (se)
        return;
      let o = g.sessionGeneration, s = Xe;
      se = !0, Me = "", w();
      try {
        let l = await O.sync({
          dry_run: s,
          prune: Qe
        });
        if (!B(g, o, i))
          return;
        if (j = l, !s)
          xe(["manifest"]), await ee("manifest");
      } catch (l) {
        if (!B(g, o, i))
          return;
        Me = z(l);
      } finally {
        if (B(g, o, i))
          se = !1, w();
      }
    }
    async function jn() {
      if (y.executeBusy)
        return;
      let o = bn(y), s = g.sessionGeneration, l;
      if (y.createdBefore.trim()) {
        let b = new Date(y.createdBefore.trim());
        if (Number.isNaN(b.getTime())) {
          y.error = "Invalid Created before date/time.", w();
          return;
        }
        l = b.toISOString();
      }
      let d = y.slug.trim() || void 0, { all: p, source: a, includeVersioned: u } = y;
      if (!p && !l && !d) {
        y.error = "Specify Created before, a Slug filter, or check All uploads.", w();
        return;
      }
      y.previewBusy = !0, w();
      try {
        let b = await O.previewPurge({
          source: a,
          created_before: l,
          slug: d,
          all: p,
          include_versioned: u
        });
        vn(y, g, o, s, i, b, u);
      } catch (b) {
        hn(y, g, o, s, i, z(b));
      } finally {
        if (yn(y, g, o, s, i))
          w();
      }
    }
    async function Gn() {
      let o = g.sessionGeneration, s = _n(y);
      if (!s)
        return;
      let { generation: l, plan: d } = s;
      w();
      try {
        let p = await O.executePurge({
          upload_ids: d.uploadIDs,
          include_versioned: d.includeVersioned
        });
        if (Sn(y, g, l, o, i, p))
          xe(), await ee(P);
      } catch (p) {
        Pn(y, g, l, o, i, z(p));
      } finally {
        if (Mn(y, g, l, o, i))
          w();
      }
    }
    function w() {
      if (ft(n), i === "booting") {
        n.append(Vn());
        return;
      }
      if (i === "signed-out") {
        n.append(Hn());
        return;
      }
      let o = t("div", "ui-shell");
      if (o.append(Kn(), qn()), _.targetItem !== null)
        o.append(Wn());
      if (J !== null)
        o.append(Xn());
      n.append(o);
    }
    function Vn() {
      let o = t("main", "auth-screen"), s = t("section", "card auth-card"), l = t("div", "auth-card-top");
      return l.append(t("h1", "brand-title", "Airplan"), et()), s.append(l, t("p", "muted-copy", "Checking server access…")), o.append(s), o;
    }
    function Hn() {
      let o = t("main", "auth-screen"), s = t("section", "card auth-card"), l = t("div", "auth-card-top"), d = t("div", "brand-block");
      if (d.append(t("h1", "brand-title", "Airplan")), d.append(t("p", "muted-copy", "Single-user management interface")), l.append(d, et()), s.append(l), f)
        s.append(Z("info", f, Ue));
      if (c)
        s.append(Z("danger", c, G));
      let p = Z("info", "Your bearer token is held strictly in memory for this browser tab only. It is never saved in browser storage or cookies, and clears on refresh or sign-out.", it);
      s.append(p);
      let a = t("form", "stack-form"), u = t("label", "field");
      u.append(t("span", "field-label", "Server bearer token"));
      let b = document.createElement("input");
      b.type = "password", b.className = "input", b.autocomplete = "current-password", b.placeholder = "Paste server bearer token", b.required = !0, b.disabled = M, u.append(b), a.append(u);
      let m = t("div", "form-actions"), h = U({
        type: "submit",
        className: "btn btn-primary",
        icon: it,
        label: M ? "Signing in…" : "Sign in",
        disabled: M
      });
      return m.append(h), a.append(m), a.addEventListener("submit", (v) => {
        v.preventDefault();
        let S = b.value;
        b.value = "", Dn(S);
      }), s.append(a), o.append(s), o;
    }
    function Kn() {
      let o = t("header", "top-bar"), s = t("div", "top-bar-inner"), l = t("div", "top-bar-brand");
      if (l.append(t("span", "brand-name", "Airplan")), k)
        l.append(A(`v${k.server_version}`, "neutral"));
      let d = t("nav", "tab-nav");
      d.setAttribute("aria-label", "Primary navigation");
      let p = [
        { id: "uploads", label: "Uploads", icon: ot },
        { id: "publish", label: "Publish", icon: Se },
        { id: "maintenance", label: "Maintenance", icon: Ge },
        { id: "connect", label: "Connect", icon: wt }
      ];
      for (let u of p) {
        let b = C === u.id, m = U({
          className: b ? "tab-button active" : "tab-button",
          icon: u.icon,
          label: u.label,
          onClick: () => {
            if (C = u.id, w(), u.id === "uploads" && !N[P].loaded && !N[P].loading)
              ee(P);
          }
        });
        if (b)
          m.setAttribute("aria-current", "page");
        d.append(m);
      }
      let a = t("div", "top-bar-controls");
      if (a.append(et()), i === "token")
        a.append(U({
          className: "btn btn-ghost btn-sm",
          icon: Mt,
          label: "Sign out",
          onClick: Zn
        }));
      return s.append(l, d, a), o.append(s), o;
    }
    function qn() {
      let o = t("main", "workspace");
      switch (C) {
        case "uploads":
          o.append(zn());
          break;
        case "publish":
          o.append(Qn());
          break;
        case "maintenance":
          o.append(oo());
          break;
        case "connect":
          o.append(lo());
          break;
      }
      return o;
    }
    function zn() {
      let o = t("section", "view-section"), s = t("div", "section-header"), l = t("div", "section-heading-group");
      l.append(t("h1", "section-title", "Uploads"));
      let d = t("div", "mode-toggle");
      d.setAttribute("role", "group"), d.setAttribute("aria-label", "Upload listing source");
      for (let T of [
        { id: "manifest", label: "Manifest" },
        { id: "storage", label: "Storage" }
      ]) {
        let E = P === T.id, H = U({
          className: E ? "active" : void 0,
          label: T.label,
          onClick: () => {
            if (P === T.id)
              return;
            if (P = T.id, w(), !N[T.id].loaded && !N[T.id].loading)
              ee(T.id);
          }
        });
        H.setAttribute("aria-pressed", String(E)), d.append(H);
      }
      let p = N[P], a = t("div", "section-actions");
      if (a.append(d, U({
        className: "btn btn-secondary btn-sm",
        icon: Ge,
        label: p.loading ? "Refreshing…" : "Refresh",
        disabled: p.loading,
        onClick: () => {
          ee(P);
        }
      })), s.append(l, a), o.append(s), N.notice)
        o.append(Z("success", N.notice, Ue));
      if (p.error)
        o.append(Z("danger", p.error, G));
      let u = p.warnings;
      if (u.length > 0)
        o.append(Z("warning", `Warnings (${u.length}): ${u.join(" | ")}`, G));
      let b = t("div", "filter-bar card"), m = t("div", "search-box");
      m.append(X(at));
      let h = document.createElement("input");
      h.type = "search", h.className = "input input-search", h.placeholder = "Search title, slug, key, ID, or URL…", h.value = he, h.setAttribute("aria-label", "Filter uploads"), h.addEventListener("input", () => {
        he = h.value, ke();
      }), m.append(h);
      let v = document.createElement("select");
      v.className = "select", v.setAttribute("aria-label", "Kind filter");
      for (let T of [
        { value: "all", label: "All kinds" },
        { value: "document", label: "Documents" },
        { value: "collection", label: "Collections" }
      ]) {
        let E = document.createElement("option");
        E.value = T.value, E.textContent = T.label, v.append(E);
      }
      v.value = ye, v.addEventListener("change", () => {
        ye = v.value, ke();
      });
      let S = document.createElement("select");
      S.className = "select", S.setAttribute("aria-label", "Sort uploads");
      for (let T of [
        { value: "newest", label: "Newest first" },
        { value: "oldest", label: "Oldest first" },
        { value: "size", label: "Largest first" },
        { value: "title", label: "Title (A–Z)" }
      ]) {
        let E = document.createElement("option");
        E.value = T.value, E.textContent = T.label, S.append(E);
      }
      S.value = Je, S.addEventListener("change", () => {
        Je = S.value, ke();
      });
      let x = t("label", "checkbox-label"), R = document.createElement("input");
      return R.type = "checkbox", R.checked = ze, R.addEventListener("change", () => {
        ze = R.checked, ke();
      }), x.append(R, t("span", void 0, "Protected only")), b.append(m, v, S, x), o.append(b), ke(), o.append(ue), o;
    }
    function ke() {
      ft(ue);
      let o = N[P], { items: s, loaded: l } = o;
      if (o.loading && !l) {
        ue.append(t("div", "card empty-state", `Loading ${P} uploads…`));
        return;
      }
      let d = Gt(jt(s, {
        query: he,
        kind: ye,
        protectedOnly: ze
      }), Je);
      if (s.length === 0) {
        let v = t("div", "card empty-state");
        v.append(t("p", "muted-copy", P === "manifest" ? "No active uploads in the server manifest yet." : "No uploads found in remote storage.")), v.append(U({
          className: "btn btn-primary btn-sm",
          icon: St,
          label: "Publish upload",
          onClick: () => {
            C = "publish", w();
          }
        })), ue.append(v);
        return;
      }
      if (d.length === 0) {
        ue.append(t("div", "card empty-state", "No uploads match the current filter criteria."));
        return;
      }
      let p = t("p", "results-summary", `Showing ${d.length} of ${s.length} ${P} upload${s.length === 1 ? "" : "s"}`);
      ue.append(p);
      let a = t("div", "card table-card"), u = t("table", "uploads-table"), b = document.createElement("thead"), m = document.createElement("tr");
      for (let v of ["Upload", "Details", "Size", "Created", "Actions"]) {
        let S = document.createElement("th");
        S.textContent = v, m.append(S);
      }
      b.append(m), u.append(b);
      let h = document.createElement("tbody");
      for (let v of d)
        h.append(Jn(v));
      u.append(h), a.append(u), ue.append(a);
    }
    function Jn(o) {
      let s = document.createElement("tr"), l = t("td", "col-upload"), d = U({
        className: "row-title-link",
        label: o.title,
        onClick: () => {
          gt(o);
        }
      });
      l.append(d);
      let p = [o.id];
      if (o.slug && o.slug !== o.title)
        p.unshift(o.slug);
      l.append(t("div", "row-subtext mono", p.join(" · ")));
      let a = t("td", "col-details"), u = t("div", "badge-row");
      if (o.kind === "collection")
        u.append(A("Collection", "info", ot));
      else if (o.kind === "document")
        u.append(A("Document", "neutral", _t));
      else
        u.append(A("Unknown", "neutral"));
      if (o.format)
        u.append(A(o.format, "neutral"));
      if (o.revision !== void 0) {
        let x = o.latestRevision !== void 0 ? `Rev ${o.revision}/${o.latestRevision}` : `Rev ${o.revision}`;
        u.append(A(x, "neutral"));
      }
      if (o.protected) {
        let x = A("Protected", "success", je);
        if (o.protectReason)
          x.title = o.protectReason;
        u.append(x);
      }
      if (o.conflict)
        u.append(A("Conflict", "danger", G));
      a.append(u);
      let b = t("td", "col-size");
      if (b.append(t("span", void 0, D(o.bytes))), o.objects !== void 0 && o.objects > 0)
        b.append(t("div", "row-subtext", `${o.objects} object${o.objects === 1 ? "" : "s"}`));
      let m = t("td", "col-time", ge(o.time)), h = t("td", "col-actions"), v = t("div", "row-actions"), S = ie(o.url, "Open", "btn btn-ghost btn-sm", me);
      if (S)
        v.append(S);
      if (le(o.url))
        v.append(ve(() => le(o.url) ?? o.url, "Copy link"));
      return v.append(U({
        className: "btn btn-ghost btn-sm",
        icon: Ue,
        label: "Inspect",
        onClick: () => {
          gt(o);
        }
      })), v.append(U({
        className: "btn btn-ghost-danger btn-sm",
        icon: _e,
        label: "Delete",
        onClick: () => {
          vt({
            target: o.target,
            label: o.title,
            isProtected: o.protected,
            protectReason: o.protectReason
          });
        }
      })), h.append(v), s.append(l, a, b, m, h), s;
    }
    function Wn() {
      let o = t("div", "drawer-backdrop");
      o.addEventListener("click", (a) => {
        if (a.target === o)
          tt();
      });
      let s = t("aside", "drawer");
      s.setAttribute("role", "dialog"), s.setAttribute("aria-modal", "true"), s.setAttribute("aria-label", "Upload inspection");
      let l = t("div", "drawer-header"), d = t("div", "drawer-title-wrap");
      if (d.append(t("h2", "drawer-title", _.targetItem?.title || "Inspect upload")), _.targetItem)
        d.append(t("div", "row-subtext mono", _.targetItem.id));
      l.append(d, U({
        className: "btn btn-ghost btn-sm",
        icon: rt,
        ariaLabel: "Close inspection",
        onClick: tt
      })), s.append(l);
      let p = t("div", "drawer-body");
      if (_.loading)
        p.append(t("p", "muted-copy", "Inspecting upload marker and objects…"));
      else if (_.error && !_.data)
        p.append(Z("danger", _.error, G));
      else if (_.data) {
        let a = _.data, u = Ae(a.marker_key, a.id), b = _.targetItem?.url || a.page?.url || "";
        if (_.notice)
          p.append(Z("success", _.notice, Ue));
        if (_.error)
          p.append(Z("danger", _.error, G));
        if (a.error)
          p.append(Z("danger", `Marker error: ${a.error}`, G));
        if (a.revision_error)
          p.append(Z("warning", `Revision error: ${a.revision_error}`, G));
        if (a.warnings.length > 0)
          p.append(Z("warning", a.warnings.join(" | "), G));
        let m = t("div", "drawer-actions"), h = ie(b, "Open page", "btn btn-primary btn-sm", me);
        if (h)
          m.append(h);
        if (le(b))
          m.append(ve(() => le(b) ?? b, "Copy URL", "Copied", "btn btn-secondary btn-sm"));
        if (a.page) {
          let I = `page:${u}`;
          m.append(U({
            className: "btn btn-secondary btn-sm",
            icon: Te,
            label: _.downloadingKey === I ? "Downloading…" : "Download page",
            disabled: _.downloadingKey !== null,
            onClick: () => {
              Fe(I, { url_or_key: u });
            }
          }));
        }
        if (a.source) {
          let I = `source:${u}`;
          m.append(U({
            className: "btn btn-secondary btn-sm",
            icon: Te,
            label: _.downloadingKey === I ? "Downloading…" : "Download source",
            disabled: _.downloadingKey !== null,
            onClick: () => {
              Fe(I, { url_or_key: u, source: !0 });
            }
          }));
        }
        if (a.diff) {
          let I = `diff:${u}`;
          m.append(U({
            className: "btn btn-secondary btn-sm",
            icon: Te,
            label: _.downloadingKey === I ? "Downloading…" : "Download diff",
            disabled: _.downloadingKey !== null,
            onClick: () => {
              Fe(I, { url_or_key: u, diff: !0 });
            }
          }));
        }
        p.append(m);
        let v = t("div", "subcard"), S = t("div", "badge-row"), x = a.state === "complete" ? "success" : a.state === "incomplete" ? "warning" : "danger";
        if (S.append(A(a.state, x)), a.kind)
          S.append(A(a.kind, "neutral"));
        if (a.format)
          S.append(A(a.format, "neutral"));
        if (a.protected)
          S.append(A("Protected", "success", je));
        v.append(S);
        let R = t("dl", "kv-grid"), T = [
          ["Upload ID", a.id],
          ["Marker key", a.marker_key],
          ["Created", ge(a.created_at)],
          ["Objects", String(a.objects)],
          ["Total bytes", D(a.bytes)],
          ["Marker version", a.marker_version !== void 0 ? `v${a.marker_version}` : "—"],
          ["Producer", a.producer_version || "—"],
          ["Renderer", a.renderer_version !== void 0 ? `gen ${a.renderer_version}` : "—"]
        ];
        if (a.revision !== void 0)
          T.push([
            "Revision",
            a.latest_revision !== void 0 ? `${a.revision} of ${a.latest_revision}` : String(a.revision)
          ]);
        for (let [I, F] of T)
          R.append(t("dt", void 0, I), t("dd", "mono", F));
        if (a.repository_url) {
          let I = ie(a.repository_url, a.repository_url, "inline-link");
          R.append(t("dt", void 0, "Repository"));
          let F = t("dd");
          F.append(I ?? t("span", "mono", a.repository_url)), R.append(F);
        }
        if (a.latest_url) {
          let I = ie(a.latest_url, "Open latest revision", "inline-link");
          R.append(t("dt", void 0, "Latest revision"));
          let F = t("dd");
          F.append(I ?? t("span", "mono", a.latest_url)), R.append(F);
        }
        if (v.append(R), p.append(v), a.versions && a.versions.revisions.length > 0) {
          let I = t("div", "subcard");
          I.append(t("h3", "subcard-title", "Revisions"));
          let F = t("ul", "object-list");
          for (let K of a.versions.revisions) {
            let ht = t("li", "object-item"), yt = t("div", "object-info"), Le = t("div", "object-name-row");
            if (Le.append(t("strong", void 0, `Revision ${K.number}`)), K.number === a.versions.current_revision)
              Le.append(A("Current", "info"));
            if (K.number === a.versions.latest_revision)
              Le.append(A("Latest", "success"));
            if (K.deleted)
              Le.append(A("Deleted", "danger"));
            yt.append(Le, t("div", "row-subtext", K.deleted ? `Deleted ${ge(K.deleted_at)}` : `Created ${ge(K.created_at)}`));
            let nt = t("div", "object-actions");
            if (!K.deleted && K.url) {
              let Re = ie(K.url, "Open", "btn btn-ghost btn-sm", me);
              if (Re)
                nt.append(Re);
            }
            if (!K.deleted && K.diff_url) {
              let Re = ie(K.diff_url, "Diff", "btn btn-ghost btn-sm", me);
              if (Re)
                nt.append(Re);
            }
            ht.append(yt, nt), F.append(ht);
          }
          I.append(F), p.append(I);
        }
        let E = t("div", "subcard");
        if (E.append(t("h3", "subcard-title", "Purge protection")), a.protected)
          E.append(t("p", "muted-copy", `Protected${a.protected_at ? ` since ${ge(a.protected_at)}` : ""}.${a.protect_reason ? ` Reason: ${a.protect_reason}` : ""}`)), E.append(U({
            className: "btn btn-secondary btn-sm",
            icon: Ut,
            label: _.protectBusy ? "Updating…" : "Unprotect",
            disabled: _.protectBusy,
            onClick: () => {
              bt(!1, "");
            }
          }));
        else {
          let I = t("form", "inline-form"), F = document.createElement("input");
          F.type = "text", F.className = "input", F.maxLength = 256, F.placeholder = "Optional protection reason (<= 256 chars)", F.disabled = _.protectBusy, I.append(F, U({
            type: "submit",
            className: "btn btn-secondary btn-sm",
            icon: Pt,
            label: _.protectBusy ? "Protecting…" : "Protect",
            disabled: _.protectBusy
          })), I.addEventListener("submit", (K) => {
            K.preventDefault(), bt(!0, F.value);
          }), E.append(I);
        }
        p.append(E);
        let H = t("div", "subcard");
        H.append(t("h3", "subcard-title", "Objects"));
        let Ce = t("ul", "object-list"), q = [];
        if (a.page)
          q.push({ obj: a.page, downloadReq: { url_or_key: u } });
        if (a.source)
          q.push({ obj: a.source, downloadReq: { url_or_key: u, source: !0 } });
        if (a.diff)
          q.push({ obj: a.diff, downloadReq: { url_or_key: u, diff: !0 } });
        for (let I of a.pages ?? [])
          if (q.push({
            obj: I.page,
            downloadReq: { url_or_key: u, page: I.path }
          }), I.source)
            q.push({
              obj: I.source,
              downloadReq: { url_or_key: u, page: I.path, source: !0 }
            });
        for (let I of a.assets ?? [])
          q.push({
            obj: I,
            downloadReq: { url_or_key: u, asset: I.name }
          });
        for (let I of a.files)
          q.push({
            obj: I,
            downloadReq: { url_or_key: I.key }
          });
        if (q.length === 0)
          H.append(t("p", "muted-copy", "No declared objects."));
        else {
          for (let I of q)
            Ce.append(Yn(I.obj, I.downloadReq));
          H.append(Ce);
        }
        p.append(H);
        let Y = t("div", "subcard subcard--danger");
        Y.append(t("h3", "subcard-title", "Delete upload"), t("p", "muted-copy", "Permanently remove all objects and append a manifest tombstone."), U({
          className: "btn btn-danger btn-sm",
          icon: _e,
          label: "Delete upload",
          onClick: () => {
            vt({
              target: u,
              label: a.title || _.targetItem?.title || a.id,
              isProtected: Boolean(a.protected),
              protectReason: a.protect_reason
            });
          }
        })), p.append(Y);
      }
      return s.append(p), o.append(s), o;
    }
    function Yn(o, s) {
      let l = t("li", "object-item"), d = t("div", "object-info"), p = t("div", "object-name-row");
      p.append(A(o.role, "neutral"), t("span", "mono", o.name), A(o.exists ? "Exists" : "Missing", o.exists ? "success" : "danger")), d.append(p, t("div", "row-subtext mono", `${o.key} · ${D(o.bytes)}${o.expected_known ? ` (expected ${D(o.expected_bytes)})` : ""}`));
      let a = t("div", "object-actions"), u = ie(o.url, "Open", "btn btn-ghost btn-sm", me);
      if (u)
        a.append(u);
      if (o.exists) {
        let b = `obj:${o.key}`;
        a.append(U({
          className: "btn btn-ghost btn-sm",
          icon: Te,
          label: _.downloadingKey === b ? "Saving…" : "Get",
          disabled: _.downloadingKey !== null,
          onClick: () => {
            Fe(b, s);
          }
        }));
      }
      return l.append(d, a), l;
    }
    function Xn() {
      let o = J, s = t("div", "modal-backdrop");
      s.addEventListener("click", (p) => {
        if (p.target === s && !oe)
          J = null, w();
      });
      let l = t("div", "card modal-dialog");
      if (l.setAttribute("role", "alertdialog"), l.setAttribute("aria-modal", "true"), l.setAttribute("aria-label", "Confirm upload deletion"), l.append(t("h2", "modal-title", "Delete upload?"), t("p", "muted-copy", `This permanently deletes "${o.label}" (${o.target}) from storage and records a manifest tombstone.`)), o.isProtected) {
        l.append(Z("warning", `This upload is purge-protected.${o.protectReason ? ` Reason: ${o.protectReason}` : ""} Confirm force deletion below to remove it.`, je));
        let p = t("label", "checkbox-label"), a = document.createElement("input");
        a.type = "checkbox", a.checked = ce, a.disabled = oe, a.addEventListener("change", () => {
          ce = a.checked, w();
        }), p.append(a, t("span", void 0, "Force delete this protected upload")), l.append(p);
      }
      if (de)
        l.append(Z("danger", de, G));
      let d = t("div", "modal-actions");
      return d.append(U({
        className: "btn btn-secondary",
        label: "Cancel",
        disabled: oe,
        onClick: () => {
          J = null, w();
        }
      }), U({
        className: "btn btn-danger",
        icon: _e,
        label: oe ? "Deleting…" : "Delete permanently",
        disabled: oe || o.isProtected && !ce,
        onClick: () => {
          Nn();
        }
      })), l.append(d), s.append(l), s;
    }
    function Qn() {
      let o = t("section", "view-section"), s = t("div", "section-header");
      s.append(t("h1", "section-title", "Publish"));
      let l = t("div", "mode-toggle");
      l.setAttribute("role", "group"), l.setAttribute("aria-label", "Publish kind");
      for (let d of [
        { id: "document", label: "Document" },
        { id: "collection", label: "Collection" }
      ]) {
        let p = We === d.id, a = U({
          className: p ? "active" : void 0,
          label: d.label,
          disabled: L,
          onClick: () => {
            if (L)
              return;
            We = d.id, Q = "", w();
          }
        });
        a.setAttribute("aria-pressed", String(p)), l.append(a);
      }
      if (s.append(l), o.append(s), Q)
        o.append(Z("danger", Q, G));
      if (pe)
        o.append(eo(pe));
      if (We === "document")
        o.append(to());
      else
        o.append(no());
      return o;
    }
    function eo(o) {
      let s = t("div", "card result-banner"), l = t("div", "result-banner-top");
      l.append(t("strong", void 0, `Published ${o.kind}: ${o.title || o.slug || o.id}`), A(D(o.bytes), "success")), s.append(l);
      let d = t("div", "result-url-row"), p = le(o.url);
      if (p) {
        let a = ie(p, p, "inline-link mono");
        if (a)
          d.append(a);
        d.append(ve(() => p, "Copy URL"));
      } else
        d.append(t("span", "mono", o.url));
      if (s.append(d), o.warnings.length > 0)
        s.append(Z("warning", o.warnings.join(" | "), G));
      return s;
    }
    function to() {
      let o = t("div", "card form-card"), s = t("div", "mode-toggle");
      s.setAttribute("role", "group"), s.setAttribute("aria-label", "Document input method");
      for (let u of [
        { id: "write", label: "Write / Paste" },
        { id: "file", label: "Upload File" }
      ]) {
        let b = re === u.id, m = U({
          className: b ? "active" : void 0,
          label: u.label,
          disabled: L,
          onClick: () => {
            if (L)
              return;
            re = u.id, w();
          }
        });
        m.setAttribute("aria-pressed", String(b)), s.append(m);
      }
      let l = t("form", "stack-form");
      if (l.append(s), re === "write") {
        let u = t("div", "form-row-2"), b = t("label", "field");
        b.append(t("span", "field-label", "Filename"));
        let m = document.createElement("input");
        m.type = "text", m.className = "input", m.value = Ye, m.placeholder = "plan.md", m.disabled = L, m.addEventListener("input", () => {
          Ye = m.value;
        }), b.append(m);
        let h = t("label", "field");
        h.append(t("span", "field-label", "Format"));
        let v = document.createElement("select");
        v.className = "select";
        for (let R of [
          { value: "", label: "Auto-detect from filename" },
          { value: "md", label: "Markdown (md)" },
          { value: "html", label: "HTML (html)" },
          { value: "txt", label: "Text / Code (txt)" }
        ]) {
          let T = document.createElement("option");
          T.value = R.value, T.textContent = R.label, v.append(T);
        }
        v.value = we, v.disabled = L, v.addEventListener("change", () => {
          we = v.value;
        }), h.append(v), u.append(b, h), l.append(u);
        let S = t("label", "field");
        S.append(t("span", "field-label", "Content"));
        let x = document.createElement("textarea");
        x.className = "textarea mono", x.rows = 12, x.placeholder = `# Plan

Write or paste Markdown, HTML, or source text…`, x.value = ae, x.disabled = L, x.addEventListener("input", () => {
          ae = x.value;
        }), S.append(x), l.append(S);
      } else {
        let u = t("div", L ? "dropzone is-disabled" : "dropzone"), b = document.createElement("input");
        b.type = "file", b.className = "dropzone-input", b.disabled = L, b.addEventListener("change", () => {
          if (L)
            return;
          W = b.files?.[0] ?? null, w();
        }), u.addEventListener("dragover", (h) => {
          if (h.preventDefault(), L)
            return;
          u.classList.add("is-dragover");
        }), u.addEventListener("dragleave", () => {
          u.classList.remove("is-dragover");
        }), u.addEventListener("drop", (h) => {
          if (h.preventDefault(), u.classList.remove("is-dragover"), L)
            return;
          let v = h.dataTransfer?.files?.[0];
          if (v)
            W = v, w();
        });
        let m = t("div", "dropzone-copy");
        if (m.append(X(Se)), W)
          m.append(t("span", "mono", `${W.name} (${D(W.size)})`));
        else
          m.append(t("span", void 0, "Drop a document file here or click to choose"));
        if (k)
          m.append(t("span", "row-subtext", `Max document size: ${D(k.limits.document_bytes)}`));
        u.append(b, m), l.append(u);
      }
      let d = t("div", "form-row-2");
      d.append(fe("Title (optional)", Be, "Custom page title", (u) => {
        Be = u;
      }, "text", L), fe("Slug (optional)", De, "e.g. migration-plan", (u) => {
        De = u;
      }, "text", L));
      let p = t("div", "form-row-2");
      p.append(fe("Language (optional)", Ze, "e.g. go, ts, python", (u) => {
        Ze = u;
      }, "text", L), fe("Repository URL (optional)", Ne, "https://github.com/owner/repo", (u) => {
        Ne = u;
      }, "url", L)), l.append(d, p);
      let a = t("div", "form-actions");
      return a.append(U({
        type: "submit",
        className: "btn btn-primary",
        icon: Se,
        label: L ? "Publishing…" : "Publish document",
        disabled: L
      })), l.append(a), l.addEventListener("submit", (u) => {
        u.preventDefault(), $n();
      }), o.append(l), o;
    }
    function no() {
      let o = t("div", "card form-card"), s = t("form", "stack-form"), l = t("div", L ? "dropzone is-disabled" : "dropzone"), d = document.createElement("input");
      d.type = "file", d.multiple = !0, d.className = "dropzone-input", d.disabled = L;
      let p = (m) => {
        if (L || !m || m.length === 0)
          return;
        let h = new Set(V.map((S) => te(S.name))), v = [...V];
        for (let S = 0;S < m.length; S += 1) {
          let x = m[S], R = te(x.name);
          if (!h.has(R))
            h.add(R), v.push(x);
        }
        V = v, w();
      };
      d.addEventListener("change", () => p(d.files)), l.addEventListener("dragover", (m) => {
        if (m.preventDefault(), L)
          return;
        l.classList.add("is-dragover");
      }), l.addEventListener("dragleave", () => {
        l.classList.remove("is-dragover");
      }), l.addEventListener("drop", (m) => {
        m.preventDefault(), l.classList.remove("is-dragover"), p(m.dataTransfer?.files);
      });
      let a = t("div", "dropzone-copy");
      if (a.append(X(Se)), a.append(t("span", void 0, "Drop collection files here or click to select multiple files")), k)
        a.append(t("span", "row-subtext", `Per file max ${D(k.limits.collection_file_bytes)} · Total max ${D(k.limits.collection_total_bytes)}`));
      if (l.append(d, a), s.append(l), V.length > 0) {
        let m = V.reduce((x, R) => x + R.size, 0), h = t("div", "subcard"), v = t("div", "section-header");
        v.append(t("span", "muted-copy", `${V.length} file${V.length === 1 ? "" : "s"} · ${D(m)}`), U({
          className: "btn btn-ghost btn-sm",
          label: "Clear all",
          disabled: L,
          onClick: () => {
            if (L)
              return;
            V = [], w();
          }
        })), h.append(v);
        let S = t("ul", "object-list");
        V.forEach((x, R) => {
          let T = t("li", "object-item"), E = k !== null && x.size > k.limits.collection_file_bytes, H = t("div", "object-info");
          if (H.append(t("span", "mono", te(x.name)), t("span", "row-subtext", D(x.size))), E)
            H.append(A("Exceeds limit", "danger"));
          T.append(H, U({
            className: "btn btn-ghost btn-sm",
            icon: rt,
            ariaLabel: `Remove ${x.name}`,
            disabled: L,
            onClick: () => {
              if (L)
                return;
              V = V.filter((Ce, q) => q !== R), w();
            }
          })), S.append(T);
        }), h.append(S), s.append(h);
      }
      let u = t("div", "form-row-2");
      u.append(fe("Title (optional)", $e, "Collection overview title", (m) => {
        $e = m;
      }, "text", L), fe("Repository URL (optional)", Oe, "https://github.com/owner/repo", (m) => {
        Oe = m;
      }, "url", L)), s.append(u);
      let b = t("div", "form-actions");
      return b.append(U({
        type: "submit",
        className: "btn btn-primary",
        icon: Se,
        label: L ? "Publishing…" : "Publish collection",
        disabled: L
      })), s.append(b), s.addEventListener("submit", (m) => {
        m.preventDefault(), On();
      }), o.append(s), o;
    }
    function oo() {
      let o = t("section", "view-section");
      return o.append(t("h1", "section-title", "Maintenance")), o.append(ro(), io()), o;
    }
    function ro() {
      let o = t("div", "card");
      o.append(t("h2", "card-title", "Manifest sync"), t("p", "muted-copy", "Reconcile remote storage ownership markers into the server manifest."));
      let s = t("form", "stack-form"), l = t("div", "checkbox-row"), d = t("label", "checkbox-label"), p = document.createElement("input");
      p.type = "checkbox", p.checked = Xe, p.disabled = se, p.addEventListener("change", () => {
        Xe = p.checked;
      }), d.append(p, t("span", void 0, "Dry run (no manifest writes)"));
      let a = t("label", "checkbox-label"), u = document.createElement("input");
      if (u.type = "checkbox", u.checked = Qe, u.disabled = se, u.addEventListener("change", () => {
        Qe = u.checked;
      }), a.append(u, t("span", void 0, "Prune missing (tombstone absent uploads)")), l.append(d, a), s.append(l), s.append(t("div", "form-actions")), s.lastElementChild.append(U({
        type: "submit",
        className: "btn btn-primary",
        icon: Ge,
        label: se ? "Running sync…" : "Run sync",
        disabled: se
      })), s.addEventListener("submit", (m) => {
        m.preventDefault(), Fn();
      }), o.append(s), Me)
        o.append(Z("danger", Me, G));
      if (j) {
        let m = t("div", "subcard"), h = t("dl", "kv-grid"), v = [
          ["Added", String(j.added_records.length)],
          ["Enriched", String(j.enriched_records.length)],
          ["Tombstones", String(j.tombstone_records.length)],
          ["Protection updates", String(j.protection_records.length)],
          ["Unchanged", String(j.unchanged)],
          ["Deferred", String(j.deferred)],
          ["Incomplete", String(j.incomplete)],
          ["Invalid", String(j.invalid)],
          ["Retained", String(j.retained)],
          ["Failures", String(j.failures.length)]
        ];
        for (let [S, x] of v)
          h.append(t("dt", void 0, S), t("dd", "mono", x));
        if (m.append(h), j.warnings.length > 0)
          m.append(Z("warning", j.warnings.join(" | "), G));
        if (j.failures.length > 0) {
          let S = t("ul", "object-list");
          for (let x of j.failures) {
            let R = t("li", "object-item");
            R.append(t("span", "mono", `${x.operation}: ${x.marker_key}`), t("span", "muted-copy", x.error)), S.append(R);
          }
          m.append(S);
        }
        o.append(m);
      }
      return o;
    }
    function io() {
      let o = t("div", "card");
      o.append(t("h2", "card-title", "Two-phase purge"), t("p", "muted-copy", "Preview eligible uploads before confirming deletion by explicit upload ID."));
      let s = t("form", "stack-form"), l = t("div", "form-row-3"), d = t("label", "field");
      d.append(t("span", "field-label", "Source"));
      let p = document.createElement("select");
      p.id = "purge-source", p.className = "select", p.disabled = y.executeBusy;
      for (let T of [
        { value: "manifest", label: "Manifest" },
        { value: "storage", label: "Storage" }
      ]) {
        let E = document.createElement("option");
        E.value = T.value, E.textContent = T.label, p.append(E);
      }
      p.value = y.source, p.addEventListener("change", () => {
        if (y.source = p.value, Pe(y))
          Ie(p);
      }), d.append(p);
      let a = t("label", "field");
      a.append(t("span", "field-label", "Created before (local time / RFC 3339)"));
      let u = document.createElement("input");
      u.id = "purge-created-before", u.type = "datetime-local", u.className = "input", u.value = y.createdBefore, u.disabled = y.executeBusy, u.addEventListener("input", () => {
        if (y.createdBefore = u.value, Pe(y))
          Ie(u);
      }), a.append(u);
      let b = fe("Slug glob filter (optional)", y.slug, "e.g. draft-*", (T, E) => {
        if (y.slug = T, Pe(y))
          Ie(E);
      }, "text", y.executeBusy, "purge-slug");
      l.append(d, a, b), s.append(l);
      let m = t("div", "checkbox-row"), h = t("label", "checkbox-label"), v = document.createElement("input");
      v.id = "purge-all", v.type = "checkbox", v.checked = y.all, v.disabled = y.executeBusy, v.addEventListener("change", () => {
        if (y.all = v.checked, Pe(y))
          Ie(v);
      }), h.append(v, t("span", void 0, "All uploads"));
      let S = t("label", "checkbox-label"), x = document.createElement("input");
      x.id = "purge-include-versioned", x.type = "checkbox", x.checked = y.includeVersioned, x.disabled = y.executeBusy, x.addEventListener("change", () => {
        if (y.includeVersioned = x.checked, Pe(y))
          Ie(x);
      }), S.append(x, t("span", void 0, "Include versioned")), m.append(h, S), s.append(m);
      let R = t("div", "form-actions");
      if (R.append(U({
        type: "submit",
        className: "btn btn-secondary",
        icon: at,
        label: y.previewBusy ? "Previewing…" : "Preview purge",
        disabled: y.previewBusy || y.executeBusy
      })), s.append(R), s.addEventListener("submit", (T) => {
        T.preventDefault(), jn();
      }), o.append(s), y.error)
        o.append(Z("danger", y.error, G));
      if (y.reviewed)
        o.append(ao(y.reviewed));
      if (y.result)
        o.append(so(y.result));
      return o;
    }
    function ao(o) {
      let s = o.preview, l = y.previewBusy || y.executeBusy, d = t("div", "subcard"), p = t("div", "badge-row");
      if (p.append(A(`${s.candidates.length} eligible`, "info"), A(`${s.protected.length} protected skipped`, "success"), A(`${s.versioned.length} versioned skipped`, "neutral"), A(`${s.invalid} invalid`, s.invalid > 0 ? "warning" : "neutral")), d.append(p), s.warnings.length > 0)
        d.append(Z("warning", s.warnings.join(" | "), G));
      if (s.candidates.length === 0)
        return d.append(t("p", "muted-copy", "No eligible purge candidates matched.")), d;
      let a = t("div", "section-actions");
      a.append(U({
        className: "btn btn-ghost btn-sm",
        label: "Select all",
        disabled: l,
        onClick: () => {
          xn(y), w();
        }
      }), U({
        className: "btn btn-ghost btn-sm",
        label: "Clear selection",
        disabled: l,
        onClick: () => {
          kn(y), w();
        }
      })), d.append(a);
      let u = t("ul", "object-list");
      for (let h of s.candidates) {
        let v = t("li", "object-item"), S = t("label", "checkbox-label"), x = document.createElement("input");
        x.type = "checkbox", x.checked = o.selectedIDs.has(h.upload_id), x.disabled = l, x.addEventListener("change", () => {
          wn(y, h.upload_id, x.checked), w();
        });
        let R = h.record.title || h.record.slug || h.record.key || h.upload_id, T = `${h.upload_id} · ${ge(h.record.time)} · ${D(h.record.total_bytes ?? h.record.bytes)}`, E = t("div", "object-info");
        E.append(t("span", void 0, R), t("span", "row-subtext mono", T)), S.append(x, E), v.append(S), u.append(v);
      }
      d.append(u);
      let b = y.pendingConfirm, m = o.selectedIDs.size;
      if (!b)
        d.append(U({
          className: "btn btn-danger",
          icon: _e,
          label: `Purge selected (${m})`,
          disabled: m === 0 || l,
          onClick: () => {
            if (Cn(y))
              w();
          }
        }));
      else {
        let h = b.uploadIDs.length, v = t("div", "subcard subcard--danger");
        v.append(t("p", void 0, `Permanently delete ${h} selected upload${h === 1 ? "" : "s"}${b.includeVersioned ? " (including versioned uploads)" : ""}? This cannot be undone.`));
        let S = t("div", "modal-actions");
        S.append(U({
          className: "btn btn-secondary btn-sm",
          label: "Cancel",
          disabled: y.executeBusy,
          onClick: () => {
            gn(y), w();
          }
        }), U({
          className: "btn btn-danger btn-sm",
          icon: _e,
          label: y.executeBusy ? "Purging…" : `Confirm purge (${h})`,
          disabled: l || h === 0,
          onClick: () => {
            Gn();
          }
        })), v.append(S), d.append(v);
      }
      return d;
    }
    function so(o) {
      let s = t("div", "subcard");
      s.append(t("h3", "subcard-title", "Purge results"));
      let l = t("ul", "object-list");
      for (let d of o.items) {
        let p = t("li", "object-item"), a = d.deleted ? A("Deleted", "success") : d.protected ? A("Protected skipped", "warning") : d.versioned ? A("Versioned skipped", "neutral") : A("Failed", "danger");
        if (p.append(t("span", "mono", d.upload_id), a), d.error)
          p.append(t("span", "muted-copy", d.error));
        l.append(p);
      }
      return s.append(l), s;
    }
    function lo() {
      let o = t("section", "view-section");
      o.append(t("h1", "section-title", "Connect"));
      let s = window.location.origin;
      if (k) {
        let H = t("div", "card");
        H.append(t("h2", "card-title", "Server capabilities & limits"));
        let Ce = t("dl", "kv-grid"), q = [
          ["Server version", k.server_version],
          ["API version", k.api_version],
          ["Upload formats", k.upload_formats.join(", ")],
          ["Marker versions", k.marker_versions.join(", ")],
          ["Document limit", D(k.limits.document_bytes)],
          ["Collection file limit", D(k.limits.collection_file_bytes)],
          ["Collection total limit", D(k.limits.collection_total_bytes)]
        ];
        if (k.document_bundle) {
          let Y = k.document_bundle;
          q.push(["Max items per upload", String(Y.max_items)], ["Max total page bytes", D(Y.max_total_page_bytes)], ["Max generated page bytes", D(Y.max_generated_page_bytes)], ["Max asset bytes", D(Y.max_asset_bytes)], ["Max total asset bytes", D(Y.max_total_asset_bytes)], ["Max metadata bytes", D(Y.max_metadata_bytes)], ["Max request bytes", D(Y.max_request_bytes)]);
        }
        for (let [Y, I] of q)
          Ce.append(t("dt", void 0, Y), t("dd", "mono", I));
        H.append(Ce), o.append(H);
      }
      let l = Vt(s), d = t("div", "card"), p = t("div", "section-header");
      p.append(t("h2", "card-title", "CLI configuration"), ve(() => l, "Copy TOML", "Copied", "btn btn-secondary btn-sm")), d.append(p, t("p", "muted-copy", "Add this profile to ~/.config/airplan/config.toml:"));
      let a = t("pre", "code-block");
      a.append(t("code", void 0, l)), d.append(a), o.append(d);
      let u = ct(s), b = Ht(s), m = t("div", "card"), h = t("div", "section-header");
      h.append(t("h2", "card-title", "MCP Streamable HTTP"), ve(() => u, "Copy MCP URL", "Copied", "btn btn-secondary btn-sm")), m.append(h, t("p", "muted-copy", "Connect remote agents using Streamable HTTP with an Authorization: Bearer <YOUR_API_TOKEN> header."));
      let v = t("div", "code-inline-row");
      v.append(X(It), t("code", "mono", u)), m.append(v);
      let S = t("div", "code-header-row");
      S.append(t("span", "field-label", "Example client configuration"), ve(() => b, "Copy JSON", "Copied", "btn btn-ghost btn-sm"));
      let x = t("pre", "code-block");
      x.append(t("code", void 0, b)), m.append(S, x), o.append(m);
      let R = t("div", "card");
      R.append(t("h2", "card-title", "OpenAPI specification"), t("p", "muted-copy", "Inspect the embedded OpenAPI 3.0.3 schema served by this instance."));
      let T = `${s.replace(/\/+$/, "")}/openapi.yaml`, E = ie(T, "Open /openapi.yaml", "btn btn-secondary btn-sm", me);
      if (E)
        R.append(E);
      return o.append(R), o;
    }
    function Ie(o) {
      let s = o.id, l = o instanceof HTMLInputElement && (o.type === "text" || o.type === "url"), d = l ? o.selectionStart : null, p = l ? o.selectionEnd : null;
      if (w(), !s)
        return;
      let a = document.getElementById(s);
      if ((a instanceof HTMLInputElement || a instanceof HTMLSelectElement) && !a.disabled) {
        if (a.focus(), a instanceof HTMLInputElement && l && d !== null && p !== null)
          try {
            a.setSelectionRange(d, p);
          } catch {}
      }
    }
    function fe(o, s, l, d, p = "text", a = !1, u) {
      let b = t("label", "field");
      b.append(t("span", "field-label", o));
      let m = document.createElement("input");
      if (u)
        m.id = u;
      return m.type = p, m.className = "input", m.value = s, m.placeholder = l, m.disabled = a, m.addEventListener("input", () => d(m.value, m)), b.append(m), b;
    }
    document.addEventListener("keydown", (o) => {
      if (o.key !== "Escape")
        return;
      if (J !== null && !oe) {
        J = null, w();
        return;
      }
      if (_.targetItem !== null)
        tt();
    }), Bn();
  }
  xo();
})();
