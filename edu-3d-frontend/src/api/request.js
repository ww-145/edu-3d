import axios from 'axios';
import { ElMessage } from 'element-plus';

// 同源请求由浏览器自动携带登录会话 Cookie。
const request = axios.create({
  baseURL: '/api',
  timeout: 10000,
});

// 响应拦截：统一处理业务错误与网络错误
request.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.config?.silent || axios.isCancel(error)) return Promise.reject(error);
    if (error.code === 'ECONNABORTED' || !error.response) {
      ElMessage.error('网络连接失败，请检查网络');
    } else if (error.response) {
      const { status, data } = error.response;
      const missingRoute = status === 404 && data?.message === '接口不存在';
      const message = missingRoute ? error.config?.missingRouteMessage || data.message : data?.message;
      ElMessage.error(message || '请求失败，请稍后重试');
    }
    return Promise.reject(error);
  }
);

export default request;
