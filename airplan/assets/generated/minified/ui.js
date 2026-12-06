(() => {
  var nt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.122.392a1.75 1.75 0 0 1 1.756 0l5.003 2.902c.83.481.83 1.68 0 2.162L8.878 8.358a1.75 1.75 0 0 1-1.756 0L2.119 5.456a1.251 1.251 0 0 1 0-2.162ZM8.125 1.69a.248.248 0 0 0-.25 0l-4.63 2.685 4.63 2.685a.248.248 0 0 0 .25 0l4.63-2.685ZM1.601 7.789a.75.75 0 0 1 1.025-.273l5.249 3.044a.248.248 0 0 0 .25 0l5.249-3.044a.75.75 0 0 1 .752 1.298l-5.248 3.044a1.75 1.75 0 0 1-1.756 0L1.874 8.814A.75.75 0 0 1 1.6 7.789Zm0 3.5a.75.75 0 0 1 1.025-.273l5.249 3.044a.248.248 0 0 0 .25 0l5.249-3.044a.75.75 0 0 1 .752 1.298l-5.248 3.044a1.75 1.75 0 0 1-1.756 0l-5.248-3.044a.75.75 0 0 1-.273-1.025Z"/></svg>';
  var ot = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>', yt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M4 8H2.5a1 1 0 0 0-1 1v5.25a.75.75 0 0 1-1.5 0V9a2.5 2.5 0 0 1 2.5-2.5H4V5.133a1.75 1.75 0 0 1 1.533-1.737l2.831-.353.76-.913c.332-.4.825-.63 1.344-.63h.782c.966 0 1.75.784 1.75 1.75V4h2.25a.75.75 0 0 1 0 1.5H13v4h2.25a.75.75 0 0 1 0 1.5H13v.75a1.75 1.75 0 0 1-1.75 1.75h-.782c-.519 0-1.012-.23-1.344-.63l-.761-.912-2.83-.354A1.75 1.75 0 0 1 4 9.867Zm6.276-4.91-.95 1.14a.753.753 0 0 1-.483.265l-3.124.39a.25.25 0 0 0-.219.248v4.734c0 .126.094.233.219.249l3.124.39a.752.752 0 0 1 .483.264l.95 1.14a.25.25 0 0 0 .192.09h.782a.25.25 0 0 0 .25-.25v-8.5a.25.25 0 0 0-.25-.25h-.782a.25.25 0 0 0-.192.09Z"/></svg>', wt = '<svg class="icon icon-check" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/></svg>', xt = '<svg class="icon icon-copy" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"/><path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"/></svg>', Se = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M11 1.75V3h2.25a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1 0-1.5H5V1.75C5 .784 5.784 0 6.75 0h2.5C10.216 0 11 .784 11 1.75ZM4.496 6.675l.66 6.6a.25.25 0 0 0 .249.225h5.19a.25.25 0 0 0 .249-.225l.66-6.6a.75.75 0 0 1 1.492.149l-.66 6.6A1.748 1.748 0 0 1 10.595 15h-5.19a1.75 1.75 0 0 1-1.741-1.575l-.66-6.6a.75.75 0 1 1 1.492-.15ZM6.5 1.75V3h3V1.75a.25.25 0 0 0-.25-.25h-2.5a.25.25 0 0 0-.25.25Z"/></svg>';
  var Le = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/><path d="M7.25 7.689V2a.75.75 0 0 1 1.5 0v5.689l1.97-1.969a.749.749 0 1 1 1.06 1.06l-3.25 3.25a.749.749 0 0 1-1.06 0L4.22 6.78a.749.749 0 1 1 1.06-1.06l1.97 1.969Z"/></svg>', kt = '<svg class="icon icon-x" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/></svg>', _t = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2 1.75C2 .784 2.784 0 3.75 0h6.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Zm6.75.062V4.25c0 .138.112.25.25.25h2.688l-.011-.013-2.914-2.914-.013-.011Z"/></svg>', Ue = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"/></svg>', rt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M10.5 0a5.499 5.499 0 1 1-1.288 10.848l-.932.932a.749.749 0 0 1-.53.22H7v.75a.749.749 0 0 1-.22.53l-.5.5a.749.749 0 0 1-.53.22H5v.75a.749.749 0 0 1-.22.53l-.5.5a.749.749 0 0 1-.53.22h-2A1.75 1.75 0 0 1 0 14.25v-2c0-.199.079-.389.22-.53l4.932-4.932A5.5 5.5 0 0 1 10.5 0Zm-4 5.5c-.001.431.069.86.205 1.269a.75.75 0 0 1-.181.768L1.5 12.56v1.69c0 .138.112.25.25.25h1.69l.06-.06v-1.19a.75.75 0 0 1 .75-.75h1.19l.06-.06v-1.19a.75.75 0 0 1 .75-.75h1.19l1.023-1.025a.75.75 0 0 1 .768-.18A4 4 0 1 0 6.5 5.5ZM11 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"/></svg>', me = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1Z"/></svg>';
  var Ct = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.75 2a.75.75 0 0 1 .75.75V7h4.25a.75.75 0 0 1 0 1.5H8.5v4.25a.75.75 0 0 1-1.5 0V8.5H2.75a.75.75 0 0 1 0-1.5H7V2.75A.75.75 0 0 1 7.75 2Z"/></svg>', St = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M4 4a4 4 0 0 1 8 0v2h.25c.966 0 1.75.784 1.75 1.75v5.5A1.75 1.75 0 0 1 12.25 15h-8.5A1.75 1.75 0 0 1 2 13.25v-5.5C2 6.784 2.784 6 3.75 6H4Zm8.25 3.5h-8.5a.25.25 0 0 0-.25.25v5.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-5.5a.25.25 0 0 0-.25-.25ZM10.5 6V4a2.5 2.5 0 1 0-5 0v2Z"/></svg>';
  var it = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M10.68 11.74a6 6 0 0 1-7.922-8.982 6 6 0 0 1 8.982 7.922l3.04 3.04a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215ZM11.5 7a4.499 4.499 0 1 0-8.997 0A4.499 4.499 0 0 0 11.5 7Z"/></svg>';
  var Fe = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M7.467.133a1.748 1.748 0 0 1 1.066 0l5.25 1.68A1.75 1.75 0 0 1 15 3.48V7c0 1.566-.32 3.182-1.303 4.682-.983 1.498-2.585 2.813-5.032 3.855a1.697 1.697 0 0 1-1.33 0c-2.447-1.042-4.049-2.357-5.032-3.855C1.32 10.182 1 8.566 1 7V3.48a1.75 1.75 0 0 1 1.217-1.667Zm.61 1.429a.25.25 0 0 0-.153 0l-5.25 1.68a.25.25 0 0 0-.174.238V7c0 1.358.275 2.666 1.057 3.86.784 1.194 2.121 2.34 4.366 3.297a.196.196 0 0 0 .154 0c2.245-.956 3.582-2.104 4.366-3.298C13.225 9.666 13.5 8.36 13.5 7V3.48a.251.251 0 0 0-.174-.237l-5.25-1.68ZM8.75 4.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 1.5 0ZM9 10.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"/></svg>', Pt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2 2.75C2 1.784 2.784 1 3.75 1h2.5a.75.75 0 0 1 0 1.5h-2.5a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h2.5a.75.75 0 0 1 0 1.5h-2.5A1.75 1.75 0 0 1 2 13.25Zm10.44 4.5-1.97-1.97a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215l3.25 3.25a.75.75 0 0 1 0 1.06l-3.25 3.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l1.97-1.97H6.75a.75.75 0 0 1 0-1.5Z"/></svg>';
  var je = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M1.705 8.005a.75.75 0 0 1 .834.656 5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.487 5.487 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 0 8 2.5Z"/></svg>', Mt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M0 2.75C0 1.784.784 1 1.75 1h12.5c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0 1 14.25 15H1.75A1.75 1.75 0 0 1 0 13.25Zm1.75-.25a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V2.75a.25.25 0 0 0-.25-.25ZM7.25 8a.749.749 0 0 1-.22.53l-2.25 2.25a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734L5.44 8 3.72 6.28a.749.749 0 0 1 .326-1.275.749.749 0 0 1 .734.215l2.25 2.25c.141.14.22.331.22.53Zm1.5 1.5h3a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1 0-1.5Z"/></svg>', Rt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M9.598 1.591a.749.749 0 0 1 .785-.175 7.001 7.001 0 1 1-8.967 8.967.75.75 0 0 1 .961-.96 5.5 5.5 0 0 0 7.046-7.046.75.75 0 0 1 .175-.786Zm1.616 1.945a7 7 0 0 1-7.678 7.678 5.499 5.499 0 1 0 7.678-7.678Z"/></svg>', It = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M8 12a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm0-1.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm5.657-8.157a.75.75 0 0 1 0 1.061l-1.061 1.06a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l1.06-1.06a.75.75 0 0 1 1.06 0Zm-9.193 9.193a.75.75 0 0 1 0 1.06l-1.06 1.061a.75.75 0 1 1-1.061-1.06l1.06-1.061a.75.75 0 0 1 1.061 0ZM8 0a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0V.75A.75.75 0 0 1 8 0ZM3 8a.75.75 0 0 1-.75.75H.75a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 3 8Zm13 0a.75.75 0 0 1-.75.75h-1.5a.75.75 0 0 1 0-1.5h1.5A.75.75 0 0 1 16 8Zm-8 5a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-1.5 0v-1.5A.75.75 0 0 1 8 13Zm3.536-1.464a.75.75 0 0 1 1.06 0l1.061 1.06a.75.75 0 0 1-1.06 1.061l-1.061-1.06a.75.75 0 0 1 0-1.061ZM2.343 2.343a.75.75 0 0 1 1.061 0l1.06 1.061a.751.751 0 0 1-.018 1.042.751.751 0 0 1-1.042.018l-1.06-1.06a.75.75 0 0 1 0-1.06Z"/></svg>';
  var Lt = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M14.25 1c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0 1 14.25 12h-3.727c.099 1.041.52 1.872 1.292 2.757A.752.752 0 0 1 11.25 16h-6.5a.75.75 0 0 1-.565-1.243c.772-.885 1.192-1.716 1.292-2.757H1.75A1.75 1.75 0 0 1 0 10.25v-7.5C0 1.784.784 1 1.75 1ZM1.75 2.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25ZM9.018 12H6.982a5.72 5.72 0 0 1-.765 2.5h3.566a5.72 5.72 0 0 1-.765-2.5Z"/></svg>';
  var Ut = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M5.5 4v2h7A1.5 1.5 0 0 1 14 7.5v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-6A1.5 1.5 0 0 1 3.499 6H4V4a4 4 0 0 1 7.371-2.154.75.75 0 0 1-1.264.808A2.5 2.5 0 0 0 5.5 4Zm-2 3.5v6h9v-6h-9Z"/></svg>', Pe = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/><path d="M11.78 4.72a.749.749 0 1 1-1.06 1.06L8.75 3.811V9.5a.75.75 0 0 1-1.5 0V3.811L5.28 5.78a.749.749 0 1 1-1.06-1.06l3.25-3.25a.749.749 0 0 1 1.06 0l3.25 3.25Z"/></svg>', V = '<svg class="icon" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"/></svg>';

  var ao = /^[a-z2-7]{26}$/;
  function so(e) {
    return e !== void 0 && Number.isInteger(e) && e >= 1 && e <= 7;
  }
  function Dt(e) {
    let n = e.split("/");
    for (let r = n.length - 1;r >= 0; r -= 1)
      if (ao.test(n[r]))
        return `${n.slice(0, r + 1).join("/")}/`;
    return "";
  }
  function lo(e) {
    let n = Dt(e);
    if (!n)
      return "";
    let r = n.slice(0, -1), i = r.lastIndexOf("/");
    return i >= 0 ? r.slice(i + 1) : r;
  }
  function Zt(e) {
    if (e.marker_key)
      return e.marker_key;
    let n = Dt(e.key);
    if (!n)
      return "";
    if (e.kind === "collection")
      return `${n}.airplan-collection.json`;
    return `${n}.airplan.json`;
  }
  function Te(e) {
    let n = Zt(e);
    if (e.bucket && n && (e.type !== "upload" || so(e.marker_version)))
      return `managed\x00${e.bucket}\x00${n}`;
    return `legacy\x00${e.key}`;
  }
  function Ve(e) {
    return JSON.stringify([e.profile ?? "", e.bucket ?? "", e.revision_chain_id ?? ""]);
  }
  function Tt(e) {
    return Boolean(e.revision_chain_id) && (e.revision ?? 0) > 0 && (e.latest_revision ?? 0) >= (e.revision ?? 0);
  }
  function at(e) {
    return Boolean(e) && e !== "0001-01-01T00:00:00Z";
  }
  function co(e) {
    delete e.protected, delete e.protected_at, delete e.protect_reason;
  }
  function Nt(e) {
    let n = new Map, r = new Map, i = new Map;
    for (let w = 0;w < e.length; w += 1) {
      let S = e[w];
      switch (S.type) {
        case "upload":
        case "upgrade":
        case "link": {
          let m = Ve(S);
          if ((S.revision ?? 0) > 0 && i.get(m)?.has(S.revision))
            continue;
          let P = { ...S };
          if (co(P), (P.type === "upgrade" || P.type === "link") && at(P.created_at))
            P.time = P.created_at;
          let N = Te(P), ye = w;
          if (P.type === "upgrade" || P.type === "link") {
            let we = n.get(N);
            if (we)
              ye = we.order;
          }
          n.set(N, { record: P, order: ye });
          break;
        }
        case "delete": {
          if (S.revision_chain_id && (S.revision ?? 0) > 0) {
            let m = Ve(S), P = i.get(m);
            if (!P)
              P = new Set, i.set(m, P);
            P.add(S.revision);
          }
          if (S.marker_key && S.bucket) {
            let m = Te(S);
            n.delete(m), r.delete(m);
            break;
          }
          for (let [m, P] of n.entries())
            if (P.record.key === S.key)
              n.delete(m), r.delete(m);
          break;
        }
        case "protect": {
          r.set(Te(S), {
            at: S.time,
            reason: S.protect_reason ?? ""
          });
          break;
        }
        case "unprotect": {
          r.delete(Te(S));
          break;
        }
      }
    }
    let l = Array.from(n.values()).sort((w, S) => w.order - S.order), f = new Map;
    for (let w of l)
      if (Tt(w.record)) {
        let S = Ve(w.record), m = w.record.latest_revision ?? 0;
        if (m > (f.get(S) ?? 0))
          f.set(S, m);
      }
    for (let [w, S] of f.entries()) {
      let m = S, P = i.get(w);
      while (m > 0 && P?.has(m))
        m -= 1;
      f.set(w, m);
    }
    let R = [];
    for (let w of l) {
      let S = { ...w.record };
      if (Tt(S)) {
        let P = f.get(Ve(S)) ?? 0;
        if (P > 0)
          S.latest_revision = P;
        else
          delete S.latest_revision;
      }
      let m = r.get(Te(S));
      if (m) {
        if (S.protected = !0, at(m.at))
          S.protected_at = m.at;
        if (m.reason)
          S.protect_reason = m.reason;
      }
      R.push(S);
    }
    return R;
  }
  function Ae(e, n) {
    if (e) {
      let r = e.lastIndexOf("/");
      if (r > 0)
        return e.slice(0, r);
    }
    return n;
  }
  function st(e) {
    let n = e.replace(/\/+$/, ""), r = n.lastIndexOf("/");
    return r >= 0 ? n.slice(r + 1) : n;
  }
  function $t(e) {
    let n = Zt(e), r = lo(n || e.key) || e.key, i = Ae(n, e.url || e.key), l = e.kind ?? (e.marker_version === void 0 || e.marker_version === 0 ? "document" : void 0), f = l === "collection" ? "" : e.slug ?? "", R = e.title || f || st(e.key) || r;
    return {
      source: "manifest",
      id: r,
      kind: l,
      title: R,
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
  function Ot(e) {
    let n = e.key ?? "", r = e.slug ?? "", i = r || (n ? st(n) : "") || e.id, l = Ae(e.marker_key, e.url || n || e.id);
    return {
      source: "storage",
      id: e.id,
      kind: e.kind,
      title: i,
      slug: r,
      key: n,
      markerKey: e.marker_key,
      url: e.url ?? "",
      target: l,
      bytes: e.bytes,
      objects: e.objects,
      time: e.last_modified,
      protected: e.protected,
      conflict: e.conflict,
      remoteUpload: e
    };
  }
  function Ft(e, n) {
    let r = (n.query ?? "").trim().toLowerCase(), i = n.kind ?? "all", l = Boolean(n.protectedOnly);
    return e.filter((f) => {
      if (i !== "all" && f.kind !== i)
        return !1;
      if (l && !f.protected)
        return !1;
      if (!r)
        return !0;
      return [f.title, f.slug, f.key, f.url, f.id, f.markerKey].join(`
`).toLowerCase().includes(r);
    });
  }
  function Ge(e, n) {
    let r = Date.parse(e), i = Date.parse(n), l = Number.isFinite(r), f = Number.isFinite(i);
    if (l && f && r !== i)
      return i - r;
    if (l !== f)
      return l ? -1 : 1;
    return n.localeCompare(e);
  }
  function jt(e, n) {
    let r = [...e];
    return r.sort((i, l) => {
      switch (n) {
        case "newest": {
          let f = Ge(i.time, l.time);
          return f !== 0 ? f : i.markerKey.localeCompare(l.markerKey);
        }
        case "oldest": {
          let f = Ge(l.time, i.time);
          return f !== 0 ? f : i.markerKey.localeCompare(l.markerKey);
        }
        case "size": {
          if (l.bytes !== i.bytes)
            return l.bytes - i.bytes;
          return Ge(i.time, l.time);
        }
        case "title": {
          let f = i.title.localeCompare(l.title, void 0, { sensitivity: "base" });
          return f !== 0 ? f : Ge(i.time, l.time);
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
    if (!at(e))
      return "—";
    let n = Date.parse(e);
    if (!Number.isFinite(n))
      return e;
    let r = new Date(n), i = (l) => String(l).padStart(2, "0");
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
      let R = f.codePointAt(0) ?? 0;
      return R >= 32 && R !== 127;
    }).join("").split(/[/\\]+/).filter(Boolean), l = i[i.length - 1] ?? "";
    if (!l || l === "." || l === "..")
      return n;
    return l;
  }
  function po(e) {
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
  function lt(e) {
    return `${e.replace(/\/+$/, "")}/mcp`;
  }
  function Gt(e) {
    return JSON.stringify({
      mcpServers: {
        airplan: {
          type: "http",
          url: lt(e),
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
  function uo(e) {
    if (!e || typeof e !== "object")
      return !1;
    let n = e;
    return typeof n.code === "string" && typeof n.title === "string" && typeof n.status === "number";
  }

  class ct {
    token = null;
    baseUrl;
    fetchImpl;
    onUnauthorized;
    constructor(e = {}) {
      this.baseUrl = (e.baseUrl ?? "").replace(/\/+$/, ""), this.fetchImpl = e.fetchImpl ?? ((n, r) => globalThis.fetch(n, r)), this.onUnauthorized = e.onUnauthorized;
    }
    setToken(e) {
      let n = e?.trim() ?? "";
      this.token = n.length > 0 ? n : null;
    }
    clearToken() {
      this.token = null;
    }
    hasToken() {
      return this.token !== null;
    }
    async request(e, n = {}, r = "application/json, application/problem+json", i = !0) {
      let l = new Headers(n.headers);
      if (!l.has("Accept"))
        l.set("Accept", r);
      if (this.token !== null)
        l.set("Authorization", `Bearer ${this.token}`);
      let f = await this.fetchImpl(`${this.baseUrl}${e}`, {
        ...n,
        headers: l,
        credentials: "same-origin"
      });
      if (!f.ok) {
        let R, w = `HTTP ${f.status}${f.statusText ? ` ${f.statusText}` : ""}`;
        if ((f.headers.get("Content-Type") ?? "").includes("json"))
          try {
            let m = await f.json();
            if (uo(m))
              R = m, w = m.detail || m.title || w;
          } catch {}
        else
          try {
            let m = (await f.text()).trim();
            if (m)
              w = m.slice(0, 200);
          } catch {}
        if (f.status === 401) {
          if (this.clearToken(), i)
            this.onUnauthorized?.();
        }
        throw new be(w, f.status, R);
      }
      return f;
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
      }, "application/octet-stream, application/problem+json, */*"), r = await n.blob(), i = n.headers.get("Content-Type") ?? "application/octet-stream", l = n.headers.get("X-Airplan-Object-Key") ?? "", f = po(n.headers.get("Content-Disposition")), R = te(f ?? (l ? st(l) : void 0));
      return { blob: r, filename: R, contentType: i, objectKey: l };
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
        let l = n instanceof File ? n.name || e.name : e.name, f = te(l, "document.md");
        r.push({
          name: "document",
          filename: f,
          contentType: n.type || "application/octet-stream",
          body: n
        });
      } else {
        let l = n;
        r.push({
          name: "document",
          filename: te(l.filename, "document.md"),
          contentType: l.contentType ?? "text/plain; charset=utf-8",
          body: l.content
        });
      }
      let i = Et(r);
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
      for (let l of n)
        r.push({
          name: "files",
          filename: te(l.name, "file"),
          contentType: l.type || "application/octet-stream",
          body: l
        });
      let i = Et(r);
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
  function fo() {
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
  function Ht(e, n) {
    let r = "";
    for (let l = 0;l < e.length; l += 1) {
      let f = e.charCodeAt(l);
      if (f >= 32 && f !== 127)
        r += e[l];
    }
    let i = r.trim();
    return i.length > 0 ? i : n;
  }
  function At(e) {
    return Ht(e, "").replaceAll("\\", "\\\\").replaceAll('"', "\\\"");
  }
  function Et(e) {
    let n = fo(), r = [];
    for (let l of e) {
      let R = `Content-Disposition: form-data; name="${At(l.name) || "part"}"`;
      if (l.filename !== void 0) {
        let m = At(te(l.filename, "file"));
        R += `; filename="${m}"`;
      }
      let w = l.contentType ?? (typeof Blob < "u" && l.body instanceof Blob && l.body.type ? l.body.type : "application/octet-stream"), S = Ht(w, "application/octet-stream");
      if (r.push(`--${n}\r
${R}\r
Content-Type: ${S}\r
\r
`), l.body instanceof Uint8Array)
        r.push(new Uint8Array(l.body));
      else
        r.push(l.body);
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
  function Kt() {
    return { sessionGeneration: 0, inspectionGeneration: 0 };
  }
  function He(e) {
    return e.sessionGeneration += 1, e.inspectionGeneration += 1, e.sessionGeneration;
  }
  function qt(e) {
    return e.inspectionGeneration += 1, {
      session: e.sessionGeneration,
      inspection: e.inspectionGeneration
    };
  }
  function B(e, n, r) {
    return r !== "signed-out" && e.sessionGeneration === n;
  }
  function re(e, n, r, i) {
    return B(e, n, i) && e.inspectionGeneration === r;
  }
  function zt() {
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
  function Jt(e, n, r) {
    let i = qt(n);
    return e.targetItem = r, e.loading = !0, e.error = "", e.data = null, e.notice = "", e.protectBusy = !1, e.downloadingKey = null, i;
  }
  function Ke(e, n) {
    qt(n), e.targetItem = null, e.loading = !1, e.error = "", e.data = null, e.notice = "", e.protectBusy = !1, e.downloadingKey = null;
  }
  function Wt(e, n, r, i, l, f) {
    if (!re(n, r, i, l))
      return !1;
    return e.data = f, !0;
  }
  function Yt(e, n, r, i, l, f) {
    if (!re(n, r, i, l))
      return !1;
    return e.error = f, !0;
  }
  function Xt(e, n, r, i, l) {
    if (!re(n, r, i, l))
      return !1;
    return e.loading = !1, !0;
  }
  function Qt(e, n, r, i, l, f, R) {
    if (!re(n, r, i, l))
      return !1;
    return e.notice = f, e.data = R, !0;
  }
  function en(e, n, r, i, l, f) {
    if (!re(n, r, i, l))
      return !1;
    return e.error = f, !0;
  }
  function tn(e, n, r, i, l) {
    if (!re(n, r, i, l))
      return !1;
    return e.protectBusy = !1, !0;
  }
  function nn(e, n, r, i, l, f) {
    if (!re(n, r, i, l))
      return !1;
    return e.error = f, !0;
  }
  function on(e, n, r, i, l) {
    if (!re(n, r, i, l))
      return !1;
    return e.downloadingKey = null, !0;
  }
  function Bt() {
    return {
      items: [],
      warnings: [],
      loaded: !1,
      loading: !1,
      error: "",
      requestGen: 0
    };
  }
  function rn() {
    return {
      manifest: Bt(),
      storage: Bt(),
      notice: ""
    };
  }
  function an(e, n = ["manifest", "storage"]) {
    for (let r of n) {
      let i = e[r];
      i.loaded = !1, i.loading = !1, i.requestGen += 1;
    }
  }
  function sn(e) {
    for (let n of ["manifest", "storage"]) {
      let r = e[n];
      r.items = [], r.warnings = [], r.loaded = !1, r.loading = !1, r.error = "", r.requestGen += 1;
    }
    e.notice = "";
  }
  function ln(e, n) {
    let r = e[n];
    return r.requestGen += 1, r.loading = !0, r.error = "", { requestGen: r.requestGen };
  }
  function dt(e, n, r, i, l, f, R, w) {
    let S = e[r];
    if (!B(n, l, f) || S.requestGen !== i)
      return !1;
    return S.items = R, S.warnings = w, S.loaded = !0, !0;
  }
  function cn(e, n, r, i, l, f, R) {
    let w = e[r];
    if (!B(n, l, f) || w.requestGen !== i)
      return !1;
    return w.error = R, !0;
  }
  function dn(e, n, r, i, l, f) {
    let R = e[r];
    if (!B(n, l, f) || R.requestGen !== i)
      return !1;
    return R.loading = !1, !0;
  }
  function pn() {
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
  function un(e) {
    e.generation += 1, e.previewBusy = !1, e.executeBusy = !1, e.error = "", e.reviewed = null, e.pendingConfirm = null, e.result = null;
  }
  function ve(e) {
    if (e.pendingConfirm === null)
      return !1;
    return e.pendingConfirm = null, !0;
  }
  function fn(e) {
    return e.generation += 1, e.reviewed = null, e.pendingConfirm = null, e.result = null, e.error = "", e.generation;
  }
  function mn(e, n, r, i, l, f, R) {
    if (!B(n, i, l) || e.generation !== r)
      return !1;
    return e.reviewed = {
      preview: f,
      includeVersioned: R,
      selectedIDs: new Set(f.candidates.map((w) => w.upload_id))
    }, e.pendingConfirm = null, !0;
  }
  function gn(e, n, r, i, l, f) {
    if (!B(n, i, l) || e.generation !== r)
      return !1;
    return e.error = f, !0;
  }
  function bn(e, n, r, i, l) {
    if (!B(n, i, l) || e.generation !== r)
      return !1;
    return e.previewBusy = !1, !0;
  }
  function vn(e, n, r) {
    if (!e.reviewed || e.previewBusy || e.executeBusy)
      return;
    if (r)
      e.reviewed.selectedIDs.add(n);
    else
      e.reviewed.selectedIDs.delete(n);
    e.pendingConfirm = null;
  }
  function hn(e) {
    if (!e.reviewed || e.previewBusy || e.executeBusy)
      return;
    e.reviewed.selectedIDs = new Set(e.reviewed.preview.candidates.map((n) => n.upload_id)), e.pendingConfirm = null;
  }
  function yn(e) {
    if (!e.reviewed || e.previewBusy || e.executeBusy)
      return;
    e.reviewed.selectedIDs = new Set, e.pendingConfirm = null;
  }
  function wn(e) {
    if (!e.reviewed || e.previewBusy || e.executeBusy || e.reviewed.selectedIDs.size === 0)
      return !1;
    return e.pendingConfirm = {
      uploadIDs: Array.from(e.reviewed.selectedIDs),
      includeVersioned: e.reviewed.includeVersioned
    }, !0;
  }
  function xn(e) {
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
  function kn(e, n, r, i, l, f) {
    if (!B(n, i, l) || e.generation !== r)
      return !1;
    return e.reviewed = null, e.pendingConfirm = null, e.result = f, !0;
  }
  function _n(e, n, r, i, l, f) {
    if (!B(n, i, l) || e.generation !== r)
      return !1;
    return e.error = f, !0;
  }
  function Cn(e, n, r, i, l) {
    if (!B(n, i, l) || e.generation !== r)
      return !1;
    return e.executeBusy = !1, !0;
  }
  function Sn(e, n) {
    if (e.inputMode === "write")
      return n.inputMode === "write" && n.content === e.content;
    return n.inputMode === "file" && n.file === e.file;
  }
  function Pn(e, n) {
    if (e.length !== n.length)
      return !1;
    for (let r = 0;r < e.length; r += 1)
      if (e[r] !== n[r])
        return !1;
    return !0;
  }

  var Mn = new Map, mo = new DOMParser, pt = new WeakMap;
  function X(e) {
    let n = Mn.get(e);
    if (!n)
      n = mo.parseFromString(e, "image/svg+xml").documentElement, Mn.set(e, n);
    return document.importNode(n, !0);
  }
  function ut(e) {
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
  function T(e) {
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
  function he(e, n = "Copy", r = "Copied", i = "btn btn-ghost btn-sm") {
    let l = t("button", i);
    l.type = "button", l.title = n, l.setAttribute("aria-label", n), l.append(X(xt), X(wt), X(kt));
    let f = t("span", "btn-label", n);
    return l.append(f), l.addEventListener("click", () => {
      go(l, f, e(), n, r);
    }), l;
  }
  async function go(e, n, r, i, l) {
    let f = pt.get(e);
    if (f !== void 0)
      window.clearTimeout(f);
    let R = !1;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function")
      try {
        await navigator.clipboard.writeText(r), R = !0;
      } catch {
        R = !1;
      }
    if (e.classList.remove("is-copied", "is-failed"), R)
      e.classList.add("is-copied"), n.textContent = l;
    else
      e.classList.add("is-failed"), n.textContent = "Copy failed";
    let w = window.setTimeout(() => {
      e.classList.remove("is-copied", "is-failed"), n.textContent = i, pt.delete(e);
    }, 1500);
    pt.set(e, w);
  }
  function E(e, n = "neutral", r) {
    let i = t("span", `badge badge--${n}`);
    if (r)
      i.append(X(r));
    return i.append(t("span", void 0, e)), i;
  }
  function Z(e, n, r) {
    let i = t("div", `alert alert--${e}`);
    if (i.setAttribute("role", e === "danger" ? "alert" : "status"), r)
      i.append(X(r));
    let l = t("div", "alert-body", n);
    return i.append(l), i;
  }
  function ie(e, n, r = "btn btn-ghost btn-sm", i) {
    let l = le(e);
    if (!l)
      return null;
    let f = document.createElement("a");
    if (f.href = l, f.target = "_blank", f.rel = "noopener noreferrer", f.className = r, i)
      f.append(X(i));
    return f.append(t("span", void 0, n)), f;
  }
  function Rn(e, n) {
    let r = te(n), i = URL.createObjectURL(e), l = document.createElement("a");
    l.href = i, l.download = r, l.hidden = !0, document.body.append(l), l.click(), l.remove(), window.setTimeout(() => {
      URL.revokeObjectURL(i);
    }, 1000);
  }

  var Ln = "airplan-ui-mode";
  function bo() {
    try {
      let e = window.localStorage.getItem(Ln);
      if (e === "light" || e === "dark" || e === "system")
        return e;
    } catch {}
    return "system";
  }
  function vo(e) {
    try {
      window.localStorage.setItem(Ln, e);
    } catch {}
  }
  function In(e) {
    document.documentElement.dataset.uiTheme = e;
  }
  function ho() {
    let e = document.getElementById("app");
    if (!e)
      return;
    let n = e, r = bo();
    In(r);
    let i = "booting", l = "", f = "", R = !1, w = null, S = "uploads", m = Kt(), P = "manifest", N = rn(), ye = "", we = "all", qe = !1, ze = "newest", k = zt(), J = null, ce = !1, ne = !1, de = "", Je = "document", oe = "write", We = "plan.md", xe = "", ae = "", W = null, Ee = "", Be = "", De = "", Ze = "", G = [], Ne = "", $e = "", I = !1, Q = "", pe = null, Ye = !0, Xe = !1, se = !1, Me = "", j = null, x = pn(), ue = t("div", "uploads-results"), O = new ct({
      onUnauthorized: () => {
        ft(), i = "signed-out", l = "", f = "Session unauthorized or token rejected. Enter a bearer token to continue.", h();
      }
    });
    function ke(o = ["manifest", "storage"]) {
      an(N, o);
    }
    function ft() {
      He(m), O.clearToken(), w = null, sn(N), Ke(k, m), J = null, ce = !1, ne = !1, de = "", ae = "", W = null, G = [], I = !1, Q = "", pe = null, se = !1, j = null, Me = "", un(x);
    }
    function Un(o) {
      r = o, In(o), vo(o), h();
    }
    function Qe() {
      let o = t("div", "mode-toggle");
      o.setAttribute("role", "group"), o.setAttribute("aria-label", "Theme mode");
      let a = [
        { mode: "system", label: "System", icon: Lt },
        { mode: "light", label: "Light", icon: It },
        { mode: "dark", label: "Dark", icon: Rt }
      ];
      for (let c of a) {
        let d = r === c.mode, p = T({
          className: d ? "active" : void 0,
          icon: c.icon,
          label: c.label,
          ariaLabel: `${c.label} theme`,
          onClick: () => Un(c.mode)
        });
        p.setAttribute("aria-pressed", String(d)), o.append(p);
      }
      return o;
    }
    async function Tn() {
      let o = He(m);
      i = "booting", h();
      try {
        let a = await O.capabilities(!1);
        if (m.sessionGeneration !== o)
          return;
        w = a, i = "ambient", h(), await ee(P);
      } catch (a) {
        if (m.sessionGeneration !== o)
          return;
        if (a instanceof be && a.status === 401) {
          i = "signed-out", l = "", f = "", h();
          return;
        }
        i = "signed-out", l = z(a), h();
      }
    }
    async function An(o) {
      let a = o.trim();
      if (!a) {
        l = "Enter a bearer token to continue.", h();
        return;
      }
      let c = He(m);
      R = !0, l = "", f = "", O.setToken(a), h();
      try {
        let d = await O.capabilities(!1);
        if (m.sessionGeneration !== c)
          return;
        w = d, i = "token", R = !1, S = "uploads", h(), await ee(P);
      } catch (d) {
        if (m.sessionGeneration !== c)
          return;
        if (O.clearToken(), R = !1, i = "signed-out", d instanceof be && d.status === 401)
          l = "Bearer token was rejected by the server.";
        else
          l = z(d);
        h();
      }
    }
    function En() {
      ft(), i = "signed-out", f = "Signed out. In-memory token and cached state cleared.", l = "", h();
    }
    async function ee(o) {
      let a = m.sessionGeneration, { requestGen: c } = ln(N, o);
      _e();
      try {
        if (o === "manifest") {
          let d = await O.listManifest(), p = Nt(d.records);
          dt(N, m, o, c, a, i, p.map($t), d.warnings);
        } else {
          let d = await O.listStorage();
          dt(N, m, o, c, a, i, d.uploads.map(Ot), d.warnings);
        }
      } catch (d) {
        cn(N, m, o, c, a, i, z(d));
      } finally {
        if (dn(N, m, o, c, a, i))
          h();
      }
    }
    async function mt(o) {
      let { session: a, inspection: c } = Jt(k, m, o);
      h();
      try {
        let d = await O.inspect(o.target);
        Wt(k, m, a, c, i, d);
      } catch (d) {
        Yt(k, m, a, c, i, z(d));
      } finally {
        if (Xt(k, m, a, c, i))
          h();
      }
    }
    function et() {
      Ke(k, m), h();
    }
    async function Oe(o, a) {
      let { sessionGeneration: c, inspectionGeneration: d } = m;
      k.downloadingKey = o, k.error = "", h();
      try {
        let p = await O.getUpload(a);
        if (!B(m, c, i))
          return;
        Rn(p.blob, p.filename);
      } catch (p) {
        nn(k, m, c, d, i, z(p));
      } finally {
        if (on(k, m, c, d, i))
          h();
      }
    }
    async function gt(o, a) {
      if (!k.data)
        return;
      let { sessionGeneration: c, inspectionGeneration: d } = m, p = Ae(k.data.marker_key, k.data.id);
      k.protectBusy = !0, k.error = "", k.notice = "", h();
      try {
        if (o)
          await O.protect(p, a.trim() || void 0);
        else
          await O.unprotect(p);
        if (B(m, c, i))
          ke();
        if (re(m, c, d, i)) {
          let s = await O.inspect(p);
          Qt(k, m, c, d, i, o ? "Upload marked as purge-protected." : "Purge protection removed.", s);
        }
        if (B(m, c, i))
          await ee(P);
      } catch (s) {
        en(k, m, c, d, i, z(s));
      } finally {
        if (tn(k, m, c, d, i))
          h();
      }
    }
    function bt(o) {
      J = o, ce = !1, ne = !1, de = "", h();
    }
    async function Bn() {
      if (!J)
        return;
      let o = m.sessionGeneration, a = J, c = ce;
      ne = !0, de = "", h();
      try {
        if (await O.deleteUpload(a.target, c), !B(m, o, i))
          return;
        if (J = null, ce = !1, k.targetItem && k.targetItem.target === a.target)
          Ke(k, m);
        N.notice = `Deleted ${a.label}.`, ke(), await ee(P);
      } catch (d) {
        if (!B(m, o, i))
          return;
        if (d instanceof be && d.problem?.code === "upload_protected")
          J = {
            ...a,
            isProtected: !0,
            protectReason: d.problem.protect_reason ?? a.protectReason
          }, de = z(d);
        else
          de = z(d);
      } finally {
        if (B(m, o, i))
          ne = !1, h();
      }
    }
    async function Dn() {
      if (I)
        return;
      if (Q = "", pe = null, oe === "file" && !W) {
        Q = "Select a document file to upload.", h();
        return;
      }
      if (oe === "write" && ae.length === 0) {
        Q = "Enter document content to publish.", h();
        return;
      }
      let o = {}, a = oe === "file" ? W.name : We.trim() || "plan.md";
      if (a)
        o.name = a;
      if (oe === "write" && xe)
        o.format = xe;
      if (Ee.trim())
        o.title = Ee.trim();
      if (Be.trim())
        o.slug = Be.trim();
      if (De.trim())
        o.lang = De.trim();
      if (Ze.trim())
        o.repository_url = Ze.trim();
      let c = m.sessionGeneration, d = {
        inputMode: oe,
        content: ae,
        file: W
      }, p = oe === "file" ? W : {
        filename: a,
        content: ae,
        contentType: xe === "html" ? "text/html; charset=utf-8" : xe === "md" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8"
      };
      I = !0, h();
      try {
        let s = await O.uploadDocument(o, p);
        if (!B(m, c, i))
          return;
        if (pe = s, Sn(d, {
          inputMode: oe,
          content: ae,
          file: W
        }))
          if (d.inputMode === "write")
            ae = "";
          else
            W = null;
        ke(), await ee(P);
      } catch (s) {
        if (!B(m, c, i))
          return;
        Q = z(s);
      } finally {
        if (B(m, c, i))
          I = !1, h();
      }
    }
    async function Zn() {
      if (I)
        return;
      if (Q = "", pe = null, G.length === 0) {
        Q = "Select at least one file for the collection.", h();
        return;
      }
      let o = {};
      if (Ne.trim())
        o.title = Ne.trim();
      if ($e.trim())
        o.repository_url = $e.trim();
      let a = m.sessionGeneration, c = [...G];
      I = !0, h();
      try {
        let d = await O.uploadCollection(o, c);
        if (!B(m, a, i))
          return;
        if (pe = d, Pn(c, G))
          G = [];
        ke(), await ee(P);
      } catch (d) {
        if (!B(m, a, i))
          return;
        Q = z(d);
      } finally {
        if (B(m, a, i))
          I = !1, h();
      }
    }
    async function Nn() {
      if (se)
        return;
      let o = m.sessionGeneration, a = Ye;
      se = !0, Me = "", h();
      try {
        let c = await O.sync({
          dry_run: a,
          prune: Xe
        });
        if (!B(m, o, i))
          return;
        if (j = c, !a)
          ke(["manifest"]), await ee("manifest");
      } catch (c) {
        if (!B(m, o, i))
          return;
        Me = z(c);
      } finally {
        if (B(m, o, i))
          se = !1, h();
      }
    }
    async function $n() {
      if (x.executeBusy)
        return;
      let o = fn(x), a = m.sessionGeneration, c;
      if (x.createdBefore.trim()) {
        let b = new Date(x.createdBefore.trim());
        if (Number.isNaN(b.getTime())) {
          x.error = "Invalid Created before date/time.", h();
          return;
        }
        c = b.toISOString();
      }
      let d = x.slug.trim() || void 0, { all: p, source: s, includeVersioned: u } = x;
      if (!p && !c && !d) {
        x.error = "Specify Created before, a Slug filter, or check All uploads.", h();
        return;
      }
      x.previewBusy = !0, h();
      try {
        let b = await O.previewPurge({
          source: s,
          created_before: c,
          slug: d,
          all: p,
          include_versioned: u
        });
        mn(x, m, o, a, i, b, u);
      } catch (b) {
        gn(x, m, o, a, i, z(b));
      } finally {
        if (bn(x, m, o, a, i))
          h();
      }
    }
    async function On() {
      let o = m.sessionGeneration, a = xn(x);
      if (!a)
        return;
      let { generation: c, plan: d } = a;
      h();
      try {
        let p = await O.executePurge({
          upload_ids: d.uploadIDs,
          include_versioned: d.includeVersioned
        });
        if (kn(x, m, c, o, i, p))
          ke(), await ee(P);
      } catch (p) {
        _n(x, m, c, o, i, z(p));
      } finally {
        if (Cn(x, m, c, o, i))
          h();
      }
    }
    function h() {
      if (ut(n), i === "booting") {
        n.append(Fn());
        return;
      }
      if (i === "signed-out") {
        n.append(jn());
        return;
      }
      let o = t("div", "ui-shell");
      if (o.append(Vn(), Gn()), k.targetItem !== null)
        o.append(qn());
      if (J !== null)
        o.append(Jn());
      n.append(o);
    }
    function Fn() {
      let o = t("main", "auth-screen"), a = t("section", "card auth-card"), c = t("div", "auth-card-top");
      return c.append(t("h1", "brand-title", "Airplan"), Qe()), a.append(c, t("p", "muted-copy", "Checking server access…")), o.append(a), o;
    }
    function jn() {
      let o = t("main", "auth-screen"), a = t("section", "card auth-card"), c = t("div", "auth-card-top"), d = t("div", "brand-block");
      if (d.append(t("h1", "brand-title", "Airplan")), d.append(t("p", "muted-copy", "Single-user management interface")), c.append(d, Qe()), a.append(c), f)
        a.append(Z("info", f, Ue));
      if (l)
        a.append(Z("danger", l, V));
      let p = Z("info", "Your bearer token is held strictly in memory for this browser tab only. It is never saved in browser storage or cookies, and clears on refresh or sign-out.", rt);
      a.append(p);
      let s = t("form", "stack-form"), u = t("label", "field");
      u.append(t("span", "field-label", "Server bearer token"));
      let b = document.createElement("input");
      b.type = "password", b.className = "input", b.autocomplete = "current-password", b.placeholder = "Paste server bearer token", b.required = !0, b.disabled = R, u.append(b), s.append(u);
      let g = t("div", "form-actions"), y = T({
        type: "submit",
        className: "btn btn-primary",
        icon: rt,
        label: R ? "Signing in…" : "Sign in",
        disabled: R
      });
      return g.append(y), s.append(g), s.addEventListener("submit", (v) => {
        v.preventDefault();
        let _ = b.value;
        b.value = "", An(_);
      }), a.append(s), o.append(a), o;
    }
    function Vn() {
      let o = t("header", "top-bar"), a = t("div", "top-bar-inner"), c = t("div", "top-bar-brand");
      if (c.append(t("span", "brand-name", "Airplan")), w)
        c.append(E(`v${w.server_version}`, "neutral"));
      let d = t("nav", "tab-nav");
      d.setAttribute("aria-label", "Primary navigation");
      let p = [
        { id: "uploads", label: "Uploads", icon: nt },
        { id: "publish", label: "Publish", icon: Pe },
        { id: "maintenance", label: "Maintenance", icon: je },
        { id: "connect", label: "Connect", icon: yt }
      ];
      for (let u of p) {
        let b = S === u.id, g = T({
          className: b ? "tab-button active" : "tab-button",
          icon: u.icon,
          label: u.label,
          onClick: () => {
            if (S = u.id, h(), u.id === "uploads" && !N[P].loaded && !N[P].loading)
              ee(P);
          }
        });
        if (b)
          g.setAttribute("aria-current", "page");
        d.append(g);
      }
      let s = t("div", "top-bar-controls");
      if (s.append(Qe()), i === "token")
        s.append(T({
          className: "btn btn-ghost btn-sm",
          icon: Pt,
          label: "Sign out",
          onClick: En
        }));
      return a.append(c, d, s), o.append(a), o;
    }
    function Gn() {
      let o = t("main", "workspace");
      switch (S) {
        case "uploads":
          o.append(Hn());
          break;
        case "publish":
          o.append(Wn());
          break;
        case "maintenance":
          o.append(eo());
          break;
        case "connect":
          o.append(io());
          break;
      }
      return o;
    }
    function Hn() {
      let o = t("section", "view-section"), a = t("div", "section-header"), c = t("div", "section-heading-group");
      c.append(t("h1", "section-title", "Uploads"));
      let d = t("div", "mode-toggle");
      d.setAttribute("role", "group"), d.setAttribute("aria-label", "Upload listing source");
      for (let U of [
        { id: "manifest", label: "Manifest" },
        { id: "storage", label: "Storage" }
      ]) {
        let A = P === U.id, H = T({
          className: A ? "active" : void 0,
          label: U.label,
          onClick: () => {
            if (P === U.id)
              return;
            if (P = U.id, h(), !N[U.id].loaded && !N[U.id].loading)
              ee(U.id);
          }
        });
        H.setAttribute("aria-pressed", String(A)), d.append(H);
      }
      let p = N[P], s = t("div", "section-actions");
      if (s.append(d, T({
        className: "btn btn-secondary btn-sm",
        icon: je,
        label: p.loading ? "Refreshing…" : "Refresh",
        disabled: p.loading,
        onClick: () => {
          ee(P);
        }
      })), a.append(c, s), o.append(a), N.notice)
        o.append(Z("success", N.notice, Ue));
      if (p.error)
        o.append(Z("danger", p.error, V));
      let u = p.warnings;
      if (u.length > 0)
        o.append(Z("warning", `Warnings (${u.length}): ${u.join(" | ")}`, V));
      let b = t("div", "filter-bar card"), g = t("div", "search-box");
      g.append(X(it));
      let y = document.createElement("input");
      y.type = "search", y.className = "input input-search", y.placeholder = "Search title, slug, key, ID, or URL…", y.value = ye, y.setAttribute("aria-label", "Filter uploads"), y.addEventListener("input", () => {
        ye = y.value, _e();
      }), g.append(y);
      let v = document.createElement("select");
      v.className = "select", v.setAttribute("aria-label", "Kind filter");
      for (let U of [
        { value: "all", label: "All kinds" },
        { value: "document", label: "Documents" },
        { value: "collection", label: "Collections" }
      ]) {
        let A = document.createElement("option");
        A.value = U.value, A.textContent = U.label, v.append(A);
      }
      v.value = we, v.addEventListener("change", () => {
        we = v.value, _e();
      });
      let _ = document.createElement("select");
      _.className = "select", _.setAttribute("aria-label", "Sort uploads");
      for (let U of [
        { value: "newest", label: "Newest first" },
        { value: "oldest", label: "Oldest first" },
        { value: "size", label: "Largest first" },
        { value: "title", label: "Title (A–Z)" }
      ]) {
        let A = document.createElement("option");
        A.value = U.value, A.textContent = U.label, _.append(A);
      }
      _.value = ze, _.addEventListener("change", () => {
        ze = _.value, _e();
      });
      let C = t("label", "checkbox-label"), L = document.createElement("input");
      return L.type = "checkbox", L.checked = qe, L.addEventListener("change", () => {
        qe = L.checked, _e();
      }), C.append(L, t("span", void 0, "Protected only")), b.append(g, v, _, C), o.append(b), _e(), o.append(ue), o;
    }
    function _e() {
      ut(ue);
      let o = N[P], { items: a, loaded: c } = o;
      if (o.loading && !c) {
        ue.append(t("div", "card empty-state", `Loading ${P} uploads…`));
        return;
      }
      let d = jt(Ft(a, {
        query: ye,
        kind: we,
        protectedOnly: qe
      }), ze);
      if (a.length === 0) {
        let v = t("div", "card empty-state");
        v.append(t("p", "muted-copy", P === "manifest" ? "No active uploads in the server manifest yet." : "No uploads found in remote storage.")), v.append(T({
          className: "btn btn-primary btn-sm",
          icon: Ct,
          label: "Publish upload",
          onClick: () => {
            S = "publish", h();
          }
        })), ue.append(v);
        return;
      }
      if (d.length === 0) {
        ue.append(t("div", "card empty-state", "No uploads match the current filter criteria."));
        return;
      }
      let p = t("p", "results-summary", `Showing ${d.length} of ${a.length} ${P} upload${a.length === 1 ? "" : "s"}`);
      ue.append(p);
      let s = t("div", "card table-card"), u = t("table", "uploads-table"), b = document.createElement("thead"), g = document.createElement("tr");
      for (let v of ["Upload", "Details", "Size", "Created", "Actions"]) {
        let _ = document.createElement("th");
        _.textContent = v, g.append(_);
      }
      b.append(g), u.append(b);
      let y = document.createElement("tbody");
      for (let v of d)
        y.append(Kn(v));
      u.append(y), s.append(u), ue.append(s);
    }
    function Kn(o) {
      let a = document.createElement("tr"), c = t("td", "col-upload"), d = T({
        className: "row-title-link",
        label: o.title,
        onClick: () => {
          mt(o);
        }
      });
      c.append(d);
      let p = [o.id];
      if (o.slug && o.slug !== o.title)
        p.unshift(o.slug);
      c.append(t("div", "row-subtext mono", p.join(" · ")));
      let s = t("td", "col-details"), u = t("div", "badge-row");
      if (o.kind === "collection")
        u.append(E("Collection", "info", nt));
      else if (o.kind === "document")
        u.append(E("Document", "neutral", _t));
      else
        u.append(E("Unknown", "neutral"));
      if (o.format)
        u.append(E(o.format, "neutral"));
      if (o.revision !== void 0) {
        let C = o.latestRevision !== void 0 ? `Rev ${o.revision}/${o.latestRevision}` : `Rev ${o.revision}`;
        u.append(E(C, "neutral"));
      }
      if (o.protected) {
        let C = E("Protected", "success", Fe);
        if (o.protectReason)
          C.title = o.protectReason;
        u.append(C);
      }
      if (o.conflict)
        u.append(E("Conflict", "danger", V));
      s.append(u);
      let b = t("td", "col-size");
      if (b.append(t("span", void 0, D(o.bytes))), o.objects !== void 0 && o.objects > 0)
        b.append(t("div", "row-subtext", `${o.objects} object${o.objects === 1 ? "" : "s"}`));
      let g = t("td", "col-time", ge(o.time)), y = t("td", "col-actions"), v = t("div", "row-actions"), _ = ie(o.url, "Open", "btn btn-ghost btn-sm", me);
      if (_)
        v.append(_);
      if (le(o.url))
        v.append(he(() => le(o.url) ?? o.url, "Copy link"));
      return v.append(T({
        className: "btn btn-ghost btn-sm",
        icon: Ue,
        label: "Inspect",
        onClick: () => {
          mt(o);
        }
      })), v.append(T({
        className: "btn btn-ghost-danger btn-sm",
        icon: Se,
        label: "Delete",
        onClick: () => {
          bt({
            target: o.target,
            label: o.title,
            isProtected: o.protected,
            protectReason: o.protectReason
          });
        }
      })), y.append(v), a.append(c, s, b, g, y), a;
    }
    function qn() {
      let o = t("div", "drawer-backdrop");
      o.addEventListener("click", (s) => {
        if (s.target === o)
          et();
      });
      let a = t("aside", "drawer");
      a.setAttribute("role", "dialog"), a.setAttribute("aria-modal", "true"), a.setAttribute("aria-label", "Upload inspection");
      let c = t("div", "drawer-header"), d = t("div", "drawer-title-wrap");
      if (d.append(t("h2", "drawer-title", k.targetItem?.title || "Inspect upload")), k.targetItem)
        d.append(t("div", "row-subtext mono", k.targetItem.id));
      c.append(d, T({
        className: "btn btn-ghost btn-sm",
        icon: ot,
        ariaLabel: "Close inspection",
        onClick: et
      })), a.append(c);
      let p = t("div", "drawer-body");
      if (k.loading)
        p.append(t("p", "muted-copy", "Inspecting upload marker and objects…"));
      else if (k.error && !k.data)
        p.append(Z("danger", k.error, V));
      else if (k.data) {
        let s = k.data, u = Ae(s.marker_key, s.id), b = k.targetItem?.url || s.page?.url || "";
        if (k.notice)
          p.append(Z("success", k.notice, Ue));
        if (k.error)
          p.append(Z("danger", k.error, V));
        if (s.error)
          p.append(Z("danger", `Marker error: ${s.error}`, V));
        if (s.revision_error)
          p.append(Z("warning", `Revision error: ${s.revision_error}`, V));
        if (s.warnings.length > 0)
          p.append(Z("warning", s.warnings.join(" | "), V));
        let g = t("div", "drawer-actions"), y = ie(b, "Open page", "btn btn-primary btn-sm", me);
        if (y)
          g.append(y);
        if (le(b))
          g.append(he(() => le(b) ?? b, "Copy URL", "Copied", "btn btn-secondary btn-sm"));
        if (s.page) {
          let M = `page:${u}`;
          g.append(T({
            className: "btn btn-secondary btn-sm",
            icon: Le,
            label: k.downloadingKey === M ? "Downloading…" : "Download page",
            disabled: k.downloadingKey !== null,
            onClick: () => {
              Oe(M, { url_or_key: u });
            }
          }));
        }
        if (s.source) {
          let M = `source:${u}`;
          g.append(T({
            className: "btn btn-secondary btn-sm",
            icon: Le,
            label: k.downloadingKey === M ? "Downloading…" : "Download source",
            disabled: k.downloadingKey !== null,
            onClick: () => {
              Oe(M, { url_or_key: u, source: !0 });
            }
          }));
        }
        if (s.diff) {
          let M = `diff:${u}`;
          g.append(T({
            className: "btn btn-secondary btn-sm",
            icon: Le,
            label: k.downloadingKey === M ? "Downloading…" : "Download diff",
            disabled: k.downloadingKey !== null,
            onClick: () => {
              Oe(M, { url_or_key: u, diff: !0 });
            }
          }));
        }
        p.append(g);
        let v = t("div", "subcard"), _ = t("div", "badge-row"), C = s.state === "complete" ? "success" : s.state === "incomplete" ? "warning" : "danger";
        if (_.append(E(s.state, C)), s.kind)
          _.append(E(s.kind, "neutral"));
        if (s.format)
          _.append(E(s.format, "neutral"));
        if (s.protected)
          _.append(E("Protected", "success", Fe));
        v.append(_);
        let L = t("dl", "kv-grid"), U = [
          ["Upload ID", s.id],
          ["Marker key", s.marker_key],
          ["Created", ge(s.created_at)],
          ["Objects", String(s.objects)],
          ["Total bytes", D(s.bytes)],
          ["Marker version", s.marker_version !== void 0 ? `v${s.marker_version}` : "—"],
          ["Producer", s.producer_version || "—"],
          ["Renderer", s.renderer_version !== void 0 ? `gen ${s.renderer_version}` : "—"]
        ];
        if (s.revision !== void 0)
          U.push([
            "Revision",
            s.latest_revision !== void 0 ? `${s.revision} of ${s.latest_revision}` : String(s.revision)
          ]);
        for (let [M, F] of U)
          L.append(t("dt", void 0, M), t("dd", "mono", F));
        if (s.repository_url) {
          let M = ie(s.repository_url, s.repository_url, "inline-link");
          L.append(t("dt", void 0, "Repository"));
          let F = t("dd");
          F.append(M ?? t("span", "mono", s.repository_url)), L.append(F);
        }
        if (s.latest_url) {
          let M = ie(s.latest_url, "Open latest revision", "inline-link");
          L.append(t("dt", void 0, "Latest revision"));
          let F = t("dd");
          F.append(M ?? t("span", "mono", s.latest_url)), L.append(F);
        }
        if (v.append(L), p.append(v), s.versions && s.versions.revisions.length > 0) {
          let M = t("div", "subcard");
          M.append(t("h3", "subcard-title", "Revisions"));
          let F = t("ul", "object-list");
          for (let K of s.versions.revisions) {
            let vt = t("li", "object-item"), ht = t("div", "object-info"), Re = t("div", "object-name-row");
            if (Re.append(t("strong", void 0, `Revision ${K.number}`)), K.number === s.versions.current_revision)
              Re.append(E("Current", "info"));
            if (K.number === s.versions.latest_revision)
              Re.append(E("Latest", "success"));
            if (K.deleted)
              Re.append(E("Deleted", "danger"));
            ht.append(Re, t("div", "row-subtext", K.deleted ? `Deleted ${ge(K.deleted_at)}` : `Created ${ge(K.created_at)}`));
            let tt = t("div", "object-actions");
            if (!K.deleted && K.url) {
              let Ie = ie(K.url, "Open", "btn btn-ghost btn-sm", me);
              if (Ie)
                tt.append(Ie);
            }
            if (!K.deleted && K.diff_url) {
              let Ie = ie(K.diff_url, "Diff", "btn btn-ghost btn-sm", me);
              if (Ie)
                tt.append(Ie);
            }
            vt.append(ht, tt), F.append(vt);
          }
          M.append(F), p.append(M);
        }
        let A = t("div", "subcard");
        if (A.append(t("h3", "subcard-title", "Purge protection")), s.protected)
          A.append(t("p", "muted-copy", `Protected${s.protected_at ? ` since ${ge(s.protected_at)}` : ""}.${s.protect_reason ? ` Reason: ${s.protect_reason}` : ""}`)), A.append(T({
            className: "btn btn-secondary btn-sm",
            icon: Ut,
            label: k.protectBusy ? "Updating…" : "Unprotect",
            disabled: k.protectBusy,
            onClick: () => {
              gt(!1, "");
            }
          }));
        else {
          let M = t("form", "inline-form"), F = document.createElement("input");
          F.type = "text", F.className = "input", F.maxLength = 256, F.placeholder = "Optional protection reason (<= 256 chars)", F.disabled = k.protectBusy, M.append(F, T({
            type: "submit",
            className: "btn btn-secondary btn-sm",
            icon: St,
            label: k.protectBusy ? "Protecting…" : "Protect",
            disabled: k.protectBusy
          })), M.addEventListener("submit", (K) => {
            K.preventDefault(), gt(!0, F.value);
          }), A.append(M);
        }
        p.append(A);
        let H = t("div", "subcard");
        H.append(t("h3", "subcard-title", "Objects"));
        let Ce = t("ul", "object-list"), q = [];
        if (s.page)
          q.push({ obj: s.page, downloadReq: { url_or_key: u } });
        if (s.source)
          q.push({ obj: s.source, downloadReq: { url_or_key: u, source: !0 } });
        if (s.diff)
          q.push({ obj: s.diff, downloadReq: { url_or_key: u, diff: !0 } });
        for (let M of s.pages ?? [])
          if (q.push({
            obj: M.page,
            downloadReq: { url_or_key: u, page: M.path }
          }), M.source)
            q.push({
              obj: M.source,
              downloadReq: { url_or_key: u, page: M.path, source: !0 }
            });
        for (let M of s.assets ?? [])
          q.push({
            obj: M,
            downloadReq: { url_or_key: u, asset: M.name }
          });
        for (let M of s.files)
          q.push({
            obj: M,
            downloadReq: { url_or_key: M.key }
          });
        if (q.length === 0)
          H.append(t("p", "muted-copy", "No declared objects."));
        else {
          for (let M of q)
            Ce.append(zn(M.obj, M.downloadReq));
          H.append(Ce);
        }
        p.append(H);
        let Y = t("div", "subcard subcard--danger");
        Y.append(t("h3", "subcard-title", "Delete upload"), t("p", "muted-copy", "Permanently remove all objects and append a manifest tombstone."), T({
          className: "btn btn-danger btn-sm",
          icon: Se,
          label: "Delete upload",
          onClick: () => {
            bt({
              target: u,
              label: s.title || k.targetItem?.title || s.id,
              isProtected: Boolean(s.protected),
              protectReason: s.protect_reason
            });
          }
        })), p.append(Y);
      }
      return a.append(p), o.append(a), o;
    }
    function zn(o, a) {
      let c = t("li", "object-item"), d = t("div", "object-info"), p = t("div", "object-name-row");
      p.append(E(o.role, "neutral"), t("span", "mono", o.name), E(o.exists ? "Exists" : "Missing", o.exists ? "success" : "danger")), d.append(p, t("div", "row-subtext mono", `${o.key} · ${D(o.bytes)}${o.expected_known ? ` (expected ${D(o.expected_bytes)})` : ""}`));
      let s = t("div", "object-actions"), u = ie(o.url, "Open", "btn btn-ghost btn-sm", me);
      if (u)
        s.append(u);
      if (o.exists) {
        let b = `obj:${o.key}`;
        s.append(T({
          className: "btn btn-ghost btn-sm",
          icon: Le,
          label: k.downloadingKey === b ? "Saving…" : "Get",
          disabled: k.downloadingKey !== null,
          onClick: () => {
            Oe(b, a);
          }
        }));
      }
      return c.append(d, s), c;
    }
    function Jn() {
      let o = J, a = t("div", "modal-backdrop");
      a.addEventListener("click", (p) => {
        if (p.target === a && !ne)
          J = null, h();
      });
      let c = t("div", "card modal-dialog");
      if (c.setAttribute("role", "alertdialog"), c.setAttribute("aria-modal", "true"), c.setAttribute("aria-label", "Confirm upload deletion"), c.append(t("h2", "modal-title", "Delete upload?"), t("p", "muted-copy", `This permanently deletes "${o.label}" (${o.target}) from storage and records a manifest tombstone.`)), o.isProtected) {
        c.append(Z("warning", `This upload is purge-protected.${o.protectReason ? ` Reason: ${o.protectReason}` : ""} Confirm force deletion below to remove it.`, Fe));
        let p = t("label", "checkbox-label"), s = document.createElement("input");
        s.type = "checkbox", s.checked = ce, s.disabled = ne, s.addEventListener("change", () => {
          ce = s.checked, h();
        }), p.append(s, t("span", void 0, "Force delete this protected upload")), c.append(p);
      }
      if (de)
        c.append(Z("danger", de, V));
      let d = t("div", "modal-actions");
      return d.append(T({
        className: "btn btn-secondary",
        label: "Cancel",
        disabled: ne,
        onClick: () => {
          J = null, h();
        }
      }), T({
        className: "btn btn-danger",
        icon: Se,
        label: ne ? "Deleting…" : "Delete permanently",
        disabled: ne || o.isProtected && !ce,
        onClick: () => {
          Bn();
        }
      })), c.append(d), a.append(c), a;
    }
    function Wn() {
      let o = t("section", "view-section"), a = t("div", "section-header");
      a.append(t("h1", "section-title", "Publish"));
      let c = t("div", "mode-toggle");
      c.setAttribute("role", "group"), c.setAttribute("aria-label", "Publish kind");
      for (let d of [
        { id: "document", label: "Document" },
        { id: "collection", label: "Collection" }
      ]) {
        let p = Je === d.id, s = T({
          className: p ? "active" : void 0,
          label: d.label,
          disabled: I,
          onClick: () => {
            if (I)
              return;
            Je = d.id, Q = "", h();
          }
        });
        s.setAttribute("aria-pressed", String(p)), c.append(s);
      }
      if (a.append(c), o.append(a), Q)
        o.append(Z("danger", Q, V));
      if (pe)
        o.append(Yn(pe));
      if (Je === "document")
        o.append(Xn());
      else
        o.append(Qn());
      return o;
    }
    function Yn(o) {
      let a = t("div", "card result-banner"), c = t("div", "result-banner-top");
      c.append(t("strong", void 0, `Published ${o.kind}: ${o.title || o.slug || o.id}`), E(D(o.bytes), "success")), a.append(c);
      let d = t("div", "result-url-row"), p = le(o.url);
      if (p) {
        let s = ie(p, p, "inline-link mono");
        if (s)
          d.append(s);
        d.append(he(() => p, "Copy URL"));
      } else
        d.append(t("span", "mono", o.url));
      if (a.append(d), o.warnings.length > 0)
        a.append(Z("warning", o.warnings.join(" | "), V));
      return a;
    }
    function Xn() {
      let o = t("div", "card form-card"), a = t("div", "mode-toggle");
      a.setAttribute("role", "group"), a.setAttribute("aria-label", "Document input method");
      for (let u of [
        { id: "write", label: "Write / Paste" },
        { id: "file", label: "Upload File" }
      ]) {
        let b = oe === u.id, g = T({
          className: b ? "active" : void 0,
          label: u.label,
          disabled: I,
          onClick: () => {
            if (I)
              return;
            oe = u.id, h();
          }
        });
        g.setAttribute("aria-pressed", String(b)), a.append(g);
      }
      let c = t("form", "stack-form");
      if (c.append(a), oe === "write") {
        let u = t("div", "form-row-2"), b = t("label", "field");
        b.append(t("span", "field-label", "Filename"));
        let g = document.createElement("input");
        g.type = "text", g.className = "input", g.value = We, g.placeholder = "plan.md", g.disabled = I, g.addEventListener("input", () => {
          We = g.value;
        }), b.append(g);
        let y = t("label", "field");
        y.append(t("span", "field-label", "Format"));
        let v = document.createElement("select");
        v.className = "select";
        for (let L of [
          { value: "", label: "Auto-detect from filename" },
          { value: "md", label: "Markdown (md)" },
          { value: "html", label: "HTML (html)" },
          { value: "txt", label: "Text / Code (txt)" }
        ]) {
          let U = document.createElement("option");
          U.value = L.value, U.textContent = L.label, v.append(U);
        }
        v.value = xe, v.disabled = I, v.addEventListener("change", () => {
          xe = v.value;
        }), y.append(v), u.append(b, y), c.append(u);
        let _ = t("label", "field");
        _.append(t("span", "field-label", "Content"));
        let C = document.createElement("textarea");
        C.className = "textarea mono", C.rows = 12, C.placeholder = `# Plan

Write or paste Markdown, HTML, or source text…`, C.value = ae, C.disabled = I, C.addEventListener("input", () => {
          ae = C.value;
        }), _.append(C), c.append(_);
      } else {
        let u = t("div", I ? "dropzone is-disabled" : "dropzone"), b = document.createElement("input");
        b.type = "file", b.className = "dropzone-input", b.disabled = I, b.addEventListener("change", () => {
          if (I)
            return;
          W = b.files?.[0] ?? null, h();
        }), u.addEventListener("dragover", (y) => {
          if (y.preventDefault(), I)
            return;
          u.classList.add("is-dragover");
        }), u.addEventListener("dragleave", () => {
          u.classList.remove("is-dragover");
        }), u.addEventListener("drop", (y) => {
          if (y.preventDefault(), u.classList.remove("is-dragover"), I)
            return;
          let v = y.dataTransfer?.files?.[0];
          if (v)
            W = v, h();
        });
        let g = t("div", "dropzone-copy");
        if (g.append(X(Pe)), W)
          g.append(t("span", "mono", `${W.name} (${D(W.size)})`));
        else
          g.append(t("span", void 0, "Drop a document file here or click to choose"));
        if (w)
          g.append(t("span", "row-subtext", `Max document size: ${D(w.limits.document_bytes)}`));
        u.append(b, g), c.append(u);
      }
      let d = t("div", "form-row-2");
      d.append(fe("Title (optional)", Ee, "Custom page title", (u) => {
        Ee = u;
      }, "text", I), fe("Slug (optional)", Be, "e.g. migration-plan", (u) => {
        Be = u;
      }, "text", I));
      let p = t("div", "form-row-2");
      p.append(fe("Language (optional)", De, "e.g. go, ts, python", (u) => {
        De = u;
      }, "text", I), fe("Repository URL (optional)", Ze, "https://github.com/owner/repo", (u) => {
        Ze = u;
      }, "url", I)), c.append(d, p);
      let s = t("div", "form-actions");
      return s.append(T({
        type: "submit",
        className: "btn btn-primary",
        icon: Pe,
        label: I ? "Publishing…" : "Publish document",
        disabled: I
      })), c.append(s), c.addEventListener("submit", (u) => {
        u.preventDefault(), Dn();
      }), o.append(c), o;
    }
    function Qn() {
      let o = t("div", "card form-card"), a = t("form", "stack-form"), c = t("div", I ? "dropzone is-disabled" : "dropzone"), d = document.createElement("input");
      d.type = "file", d.multiple = !0, d.className = "dropzone-input", d.disabled = I;
      let p = (g) => {
        if (I || !g || g.length === 0)
          return;
        let y = new Set(G.map((_) => te(_.name))), v = [...G];
        for (let _ = 0;_ < g.length; _ += 1) {
          let C = g[_], L = te(C.name);
          if (!y.has(L))
            y.add(L), v.push(C);
        }
        G = v, h();
      };
      d.addEventListener("change", () => p(d.files)), c.addEventListener("dragover", (g) => {
        if (g.preventDefault(), I)
          return;
        c.classList.add("is-dragover");
      }), c.addEventListener("dragleave", () => {
        c.classList.remove("is-dragover");
      }), c.addEventListener("drop", (g) => {
        g.preventDefault(), c.classList.remove("is-dragover"), p(g.dataTransfer?.files);
      });
      let s = t("div", "dropzone-copy");
      if (s.append(X(Pe)), s.append(t("span", void 0, "Drop collection files here or click to select multiple files")), w)
        s.append(t("span", "row-subtext", `Per file max ${D(w.limits.collection_file_bytes)} · Total max ${D(w.limits.collection_total_bytes)}`));
      if (c.append(d, s), a.append(c), G.length > 0) {
        let g = G.reduce((C, L) => C + L.size, 0), y = t("div", "subcard"), v = t("div", "section-header");
        v.append(t("span", "muted-copy", `${G.length} file${G.length === 1 ? "" : "s"} · ${D(g)}`), T({
          className: "btn btn-ghost btn-sm",
          label: "Clear all",
          disabled: I,
          onClick: () => {
            if (I)
              return;
            G = [], h();
          }
        })), y.append(v);
        let _ = t("ul", "object-list");
        G.forEach((C, L) => {
          let U = t("li", "object-item"), A = w !== null && C.size > w.limits.collection_file_bytes, H = t("div", "object-info");
          if (H.append(t("span", "mono", te(C.name)), t("span", "row-subtext", D(C.size))), A)
            H.append(E("Exceeds limit", "danger"));
          U.append(H, T({
            className: "btn btn-ghost btn-sm",
            icon: ot,
            ariaLabel: `Remove ${C.name}`,
            disabled: I,
            onClick: () => {
              if (I)
                return;
              G = G.filter((Ce, q) => q !== L), h();
            }
          })), _.append(U);
        }), y.append(_), a.append(y);
      }
      let u = t("div", "form-row-2");
      u.append(fe("Title (optional)", Ne, "Collection overview title", (g) => {
        Ne = g;
      }, "text", I), fe("Repository URL (optional)", $e, "https://github.com/owner/repo", (g) => {
        $e = g;
      }, "url", I)), a.append(u);
      let b = t("div", "form-actions");
      return b.append(T({
        type: "submit",
        className: "btn btn-primary",
        icon: Pe,
        label: I ? "Publishing…" : "Publish collection",
        disabled: I
      })), a.append(b), a.addEventListener("submit", (g) => {
        g.preventDefault(), Zn();
      }), o.append(a), o;
    }
    function eo() {
      let o = t("section", "view-section");
      return o.append(t("h1", "section-title", "Maintenance")), o.append(to(), no()), o;
    }
    function to() {
      let o = t("div", "card");
      o.append(t("h2", "card-title", "Manifest sync"), t("p", "muted-copy", "Reconcile remote storage ownership markers into the server manifest."));
      let a = t("form", "stack-form"), c = t("div", "checkbox-row"), d = t("label", "checkbox-label"), p = document.createElement("input");
      p.type = "checkbox", p.checked = Ye, p.disabled = se, p.addEventListener("change", () => {
        Ye = p.checked;
      }), d.append(p, t("span", void 0, "Dry run (no manifest writes)"));
      let s = t("label", "checkbox-label"), u = document.createElement("input");
      if (u.type = "checkbox", u.checked = Xe, u.disabled = se, u.addEventListener("change", () => {
        Xe = u.checked;
      }), s.append(u, t("span", void 0, "Prune missing (tombstone absent uploads)")), c.append(d, s), a.append(c), a.append(t("div", "form-actions")), a.lastElementChild.append(T({
        type: "submit",
        className: "btn btn-primary",
        icon: je,
        label: se ? "Running sync…" : "Run sync",
        disabled: se
      })), a.addEventListener("submit", (g) => {
        g.preventDefault(), Nn();
      }), o.append(a), Me)
        o.append(Z("danger", Me, V));
      if (j) {
        let g = t("div", "subcard"), y = t("dl", "kv-grid"), v = [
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
        for (let [_, C] of v)
          y.append(t("dt", void 0, _), t("dd", "mono", C));
        if (g.append(y), j.warnings.length > 0)
          g.append(Z("warning", j.warnings.join(" | "), V));
        if (j.failures.length > 0) {
          let _ = t("ul", "object-list");
          for (let C of j.failures) {
            let L = t("li", "object-item");
            L.append(t("span", "mono", `${C.operation}: ${C.marker_key}`), t("span", "muted-copy", C.error)), _.append(L);
          }
          g.append(_);
        }
        o.append(g);
      }
      return o;
    }
    function no() {
      let o = t("div", "card");
      o.append(t("h2", "card-title", "Two-phase purge"), t("p", "muted-copy", "Preview eligible uploads before confirming deletion by explicit upload ID."));
      let a = t("form", "stack-form"), c = t("div", "form-row-3"), d = t("label", "field");
      d.append(t("span", "field-label", "Source"));
      let p = document.createElement("select");
      p.className = "select";
      for (let U of [
        { value: "manifest", label: "Manifest" },
        { value: "storage", label: "Storage" }
      ]) {
        let A = document.createElement("option");
        A.value = U.value, A.textContent = U.label, p.append(A);
      }
      p.value = x.source, p.addEventListener("change", () => {
        if (x.source = p.value, ve(x))
          h();
      }), d.append(p);
      let s = t("label", "field");
      s.append(t("span", "field-label", "Created before (local time / RFC 3339)"));
      let u = document.createElement("input");
      u.type = "datetime-local", u.className = "input", u.value = x.createdBefore, u.addEventListener("input", () => {
        if (x.createdBefore = u.value, ve(x))
          h();
      }), s.append(u);
      let b = fe("Slug glob filter (optional)", x.slug, "e.g. draft-*", (U) => {
        if (x.slug = U, ve(x))
          h();
      });
      c.append(d, s, b), a.append(c);
      let g = t("div", "checkbox-row"), y = t("label", "checkbox-label"), v = document.createElement("input");
      v.type = "checkbox", v.checked = x.all, v.addEventListener("change", () => {
        if (x.all = v.checked, ve(x))
          h();
      }), y.append(v, t("span", void 0, "All uploads"));
      let _ = t("label", "checkbox-label"), C = document.createElement("input");
      C.type = "checkbox", C.checked = x.includeVersioned, C.addEventListener("change", () => {
        if (x.includeVersioned = C.checked, ve(x))
          h();
      }), _.append(C, t("span", void 0, "Include versioned")), g.append(y, _), a.append(g);
      let L = t("div", "form-actions");
      if (L.append(T({
        type: "submit",
        className: "btn btn-secondary",
        icon: it,
        label: x.previewBusy ? "Previewing…" : "Preview purge",
        disabled: x.previewBusy || x.executeBusy
      })), a.append(L), a.addEventListener("submit", (U) => {
        U.preventDefault(), $n();
      }), o.append(a), x.error)
        o.append(Z("danger", x.error, V));
      if (x.reviewed)
        o.append(oo(x.reviewed));
      if (x.result)
        o.append(ro(x.result));
      return o;
    }
    function oo(o) {
      let a = o.preview, c = x.previewBusy || x.executeBusy, d = t("div", "subcard"), p = t("div", "badge-row");
      if (p.append(E(`${a.candidates.length} eligible`, "info"), E(`${a.protected.length} protected skipped`, "success"), E(`${a.versioned.length} versioned skipped`, "neutral"), E(`${a.invalid} invalid`, a.invalid > 0 ? "warning" : "neutral")), d.append(p), a.warnings.length > 0)
        d.append(Z("warning", a.warnings.join(" | "), V));
      if (a.candidates.length === 0)
        return d.append(t("p", "muted-copy", "No eligible purge candidates matched.")), d;
      let s = t("div", "section-actions");
      s.append(T({
        className: "btn btn-ghost btn-sm",
        label: "Select all",
        disabled: c,
        onClick: () => {
          hn(x), h();
        }
      }), T({
        className: "btn btn-ghost btn-sm",
        label: "Clear selection",
        disabled: c,
        onClick: () => {
          yn(x), h();
        }
      })), d.append(s);
      let u = t("ul", "object-list");
      for (let y of a.candidates) {
        let v = t("li", "object-item"), _ = t("label", "checkbox-label"), C = document.createElement("input");
        C.type = "checkbox", C.checked = o.selectedIDs.has(y.upload_id), C.disabled = c, C.addEventListener("change", () => {
          vn(x, y.upload_id, C.checked), h();
        });
        let L = y.record.title || y.record.slug || y.record.key || y.upload_id, U = `${y.upload_id} · ${ge(y.record.time)} · ${D(y.record.total_bytes ?? y.record.bytes)}`, A = t("div", "object-info");
        A.append(t("span", void 0, L), t("span", "row-subtext mono", U)), _.append(C, A), v.append(_), u.append(v);
      }
      d.append(u);
      let b = x.pendingConfirm, g = o.selectedIDs.size;
      if (!b)
        d.append(T({
          className: "btn btn-danger",
          icon: Se,
          label: `Purge selected (${g})`,
          disabled: g === 0 || c,
          onClick: () => {
            if (wn(x))
              h();
          }
        }));
      else {
        let y = b.uploadIDs.length, v = t("div", "subcard subcard--danger");
        v.append(t("p", void 0, `Permanently delete ${y} selected upload${y === 1 ? "" : "s"}? This cannot be undone.`));
        let _ = t("div", "modal-actions");
        _.append(T({
          className: "btn btn-secondary btn-sm",
          label: "Cancel",
          disabled: x.executeBusy,
          onClick: () => {
            ve(x), h();
          }
        }), T({
          className: "btn btn-danger btn-sm",
          icon: Se,
          label: x.executeBusy ? "Purging…" : `Confirm purge (${y})`,
          disabled: c || y === 0,
          onClick: () => {
            On();
          }
        })), v.append(_), d.append(v);
      }
      return d;
    }
    function ro(o) {
      let a = t("div", "subcard");
      a.append(t("h3", "subcard-title", "Purge results"));
      let c = t("ul", "object-list");
      for (let d of o.items) {
        let p = t("li", "object-item"), s = d.deleted ? E("Deleted", "success") : d.protected ? E("Protected skipped", "warning") : d.versioned ? E("Versioned skipped", "neutral") : E("Failed", "danger");
        if (p.append(t("span", "mono", d.upload_id), s), d.error)
          p.append(t("span", "muted-copy", d.error));
        c.append(p);
      }
      return a.append(c), a;
    }
    function io() {
      let o = t("section", "view-section");
      o.append(t("h1", "section-title", "Connect"));
      let a = window.location.origin;
      if (w) {
        let H = t("div", "card");
        H.append(t("h2", "card-title", "Server capabilities & limits"));
        let Ce = t("dl", "kv-grid"), q = [
          ["Server version", w.server_version],
          ["API version", w.api_version],
          ["Upload formats", w.upload_formats.join(", ")],
          ["Marker versions", w.marker_versions.join(", ")],
          ["Document limit", D(w.limits.document_bytes)],
          ["Collection file limit", D(w.limits.collection_file_bytes)],
          ["Collection total limit", D(w.limits.collection_total_bytes)]
        ];
        if (w.document_bundle) {
          let Y = w.document_bundle;
          q.push(["Max items per upload", String(Y.max_items)], ["Max total page bytes", D(Y.max_total_page_bytes)], ["Max generated page bytes", D(Y.max_generated_page_bytes)], ["Max asset bytes", D(Y.max_asset_bytes)], ["Max total asset bytes", D(Y.max_total_asset_bytes)], ["Max metadata bytes", D(Y.max_metadata_bytes)], ["Max request bytes", D(Y.max_request_bytes)]);
        }
        for (let [Y, M] of q)
          Ce.append(t("dt", void 0, Y), t("dd", "mono", M));
        H.append(Ce), o.append(H);
      }
      let c = Vt(a), d = t("div", "card"), p = t("div", "section-header");
      p.append(t("h2", "card-title", "CLI configuration"), he(() => c, "Copy TOML", "Copied", "btn btn-secondary btn-sm")), d.append(p, t("p", "muted-copy", "Add this profile to ~/.config/airplan/config.toml:"));
      let s = t("pre", "code-block");
      s.append(t("code", void 0, c)), d.append(s), o.append(d);
      let u = lt(a), b = Gt(a), g = t("div", "card"), y = t("div", "section-header");
      y.append(t("h2", "card-title", "MCP Streamable HTTP"), he(() => u, "Copy MCP URL", "Copied", "btn btn-secondary btn-sm")), g.append(y, t("p", "muted-copy", "Connect remote agents using Streamable HTTP with an Authorization: Bearer <YOUR_API_TOKEN> header."));
      let v = t("div", "code-inline-row");
      v.append(X(Mt), t("code", "mono", u)), g.append(v);
      let _ = t("div", "code-header-row");
      _.append(t("span", "field-label", "Example client configuration"), he(() => b, "Copy JSON", "Copied", "btn btn-ghost btn-sm"));
      let C = t("pre", "code-block");
      C.append(t("code", void 0, b)), g.append(_, C), o.append(g);
      let L = t("div", "card");
      L.append(t("h2", "card-title", "OpenAPI specification"), t("p", "muted-copy", "Inspect the embedded OpenAPI 3.0.3 schema served by this instance."));
      let U = `${a.replace(/\/+$/, "")}/openapi.yaml`, A = ie(U, "Open /openapi.yaml", "btn btn-secondary btn-sm", me);
      if (A)
        L.append(A);
      return o.append(L), o;
    }
    function fe(o, a, c, d, p = "text", s = !1) {
      let u = t("label", "field");
      u.append(t("span", "field-label", o));
      let b = document.createElement("input");
      return b.type = p, b.className = "input", b.value = a, b.placeholder = c, b.disabled = s, b.addEventListener("input", () => d(b.value)), u.append(b), u;
    }
    document.addEventListener("keydown", (o) => {
      if (o.key !== "Escape")
        return;
      if (J !== null && !ne) {
        J = null, h();
        return;
      }
      if (k.targetItem !== null)
        et();
    }), Tn();
  }
  ho();
})();
