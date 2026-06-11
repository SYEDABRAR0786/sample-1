export const BACKEND_URL = import.meta.env.VITE_API_URL 
  ? import.meta.env.VITE_API_URL.replace(/\/api$/, '') 
  : (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5001'
    : 'https://website-ncc.onrender.com');

const BASE_URL = import.meta.env.VITE_API_URL 
  ? `${import.meta.env.VITE_API_URL.replace(/\/api$/, '')}/api` 
  : (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? '/api'
    : 'https://website-ncc.onrender.com/api');

const api = {
  getHeaders(isMultipart = false) {
    const headers = {};
    if (!isMultipart) {
      headers['Content-Type'] = 'application/json';
    }
    const token = localStorage.getItem('ncc_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  },

  async request(endpoint, method = 'GET', body = null, isMultipart = false) {
    const url = `${BASE_URL}${endpoint}`;
    const options = {
      method,
      headers: this.getHeaders(isMultipart)
    };

    if (body) {
      options.body = isMultipart ? body : JSON.stringify(body);
    }

    try {
      console.log(`[API Request] ${method} ${url}`);
      const response = await fetch(url, options);
      console.log(`[API Response] ${method} ${url} - Status: ${response.status}`);
      
      const contentType = response.headers.get('content-type') || '';
      let data = null;
      
      if (response.status !== 204) {
        if (!contentType.includes('application/json')) {
          const text = await response.text();
          throw new Error(`Server returned non-JSON response (Status: ${response.status}). Ensure the API URL is correct. Body: ${text.substring(0, 50)}...`);
        }
        
        try {
          data = await response.json();
        } catch (parseError) {
          throw new Error(`Failed to parse JSON response: ${parseError.message}`);
        }
      }
      
      if (!response.ok) {
        throw new Error((data && data.message) || `API Error (Status: ${response.status})`);
      }
      
      return data;
    } catch (error) {
      console.error(`API Error on ${method} ${endpoint}:`, error);
      throw error;
    }
  },

  get(endpoint) {
    return this.request(endpoint, 'GET');
  },

  post(endpoint, body, isMultipart = false) {
    return this.request(endpoint, 'POST', body, isMultipart);
  },

  put(endpoint, body) {
    return this.request(endpoint, 'PUT', body);
  },

  delete(endpoint) {
    return this.request(endpoint, 'DELETE');
  }
};

export default api;
