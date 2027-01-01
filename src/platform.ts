/** Windows와 Android가 같은 화면 코드를 쓴다. 다르게 해야 하는 곳만 이것으로 나눈다. */
export const IS_ANDROID = /Android/.test(navigator.userAgent);
