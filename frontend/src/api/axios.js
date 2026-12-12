import { confirmLateSla } from '../utils/slaConfirmation';
import axios from 'axios';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/*
|--------------------------------------------------------------------------
| Konfigurasi API
|--------------------------------------------------------------------------
*/

const normalizeBaseUrl = (baseUrl) => {
    return String(baseUrl || '')
        .trim()
        .replace(/\/+$/, '');
};

const getApiBaseUrl = () => {
    const environmentUrl = normalizeBaseUrl(
        import.meta.env.VITE_API_URL
    );

    if (environmentUrl) {
        return environmentUrl;
    }

    if (import.meta.env.DEV) {
        return '/api';
    }

    return `${window.location.origin}/api`;
};

/*
|--------------------------------------------------------------------------
| Session Management
|--------------------------------------------------------------------------
*/

const clearLocalSession = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
};

/*
|--------------------------------------------------------------------------
| Endpoint Pemulihan Akun
|--------------------------------------------------------------------------
*/

const isRecoveryRequest = (config) => {
    const url = String(config?.url || '');

    return /^\/account\/recovery\/(request|status|reset)\/?$/.test(
        url
    );
};

const isLoginRequest = (config) => {
    const url = String(config?.url || '');

    return /^\/admin\/login\/?$/.test(url);
};

/*
|--------------------------------------------------------------------------
| Validasi Ukuran File
|--------------------------------------------------------------------------
*/

const assertFileUploadLimit = (formData) => {
    if (!(formData instanceof FormData)) {
        return;
    }

    for (const [field, value] of formData.entries()) {
        if (
            typeof Blob !== 'undefined' &&
            value instanceof Blob &&
            value.size > MAX_UPLOAD_BYTES
        ) {
            const filename =
                typeof value.name === 'string' &&
                value.name
                    ? value.name
                    : field;

            throw new Error(
                `File "${filename}" melebihi batas 5 MB. ` +
                'Silakan pilih file dengan ukuran maksimal 5 MB.'
            );
        }
    }
};

/*
|--------------------------------------------------------------------------
| Axios Instance
|--------------------------------------------------------------------------
*/

const api = axios.create({
    baseURL: getApiBaseUrl(),

    timeout: 30000,

    withCredentials: false,

    headers: {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    },
});

/*
|--------------------------------------------------------------------------
| Request Interceptor
|--------------------------------------------------------------------------
*/

api.interceptors.request.use(
    (config) => {
        config.headers = config.headers || {};

        const recoveryRequest =
            isRecoveryRequest(config);

        const loginRequest =
            isLoginRequest(config);

        /*
         * Endpoint pemulihan menggunakan cookie
         * HttpOnly, bukan token login Sanctum.
         */

        if (recoveryRequest) {
            config.withCredentials = true;

            config.headers['Content-Type'] =
                'application/json';

            if (
                typeof config.headers.delete === 'function'
            ) {
                config.headers.delete('Authorization');
            } else {
                delete config.headers.Authorization;
            }
        } else {
            config.withCredentials = false;

            const token = localStorage.getItem(
                'admin_token'
            );

            if (token && !loginRequest) {
                config.headers.Authorization =
                    `Bearer ${token}`;
            } else {
                if (
                    typeof config.headers.delete === 'function'
                ) {
                    config.headers.delete('Authorization');
                } else {
                    delete config.headers.Authorization;
                }
            }
        }

        /*
         * Validasi ukuran file maksimal 5 MB.
         */

        if (config.data instanceof FormData) {
            assertFileUploadLimit(config.data);

            if (
                typeof config.headers.delete === 'function'
            ) {
                config.headers.delete('Content-Type');
            } else {
                delete config.headers['Content-Type'];
            }
        }

        return config;
    },

    (error) => Promise.reject(error)
);

/*
|--------------------------------------------------------------------------
| Refresh Notifikasi
|--------------------------------------------------------------------------
*/

const shouldRefreshNotifications = (config) => {
    const method = String(
        config?.method || 'get'
    ).toLowerCase();

    if (
        !['post', 'put', 'patch', 'delete'].includes(
            method
        )
    ) {
        return false;
    }

    const url = String(config?.url || '');

    return /\/(orders|humas-service-requests|borrow-requests|products)(\/|$)/.test(
        url
    );
};

/*
|--------------------------------------------------------------------------
| Dashboard Analytics
|--------------------------------------------------------------------------
*/

const isDashboardAnalyticsResponse = (response) => {
    const url = String(
        response?.config?.url || ''
    );

    const method = String(
        response?.config?.method || 'get'
    ).toLowerCase();

    return (
        method === 'get' &&
        /\/dashboard\/analytics(?:\?.*)?$/.test(url) &&
        response?.data?.success === true
    );
};

/*
|--------------------------------------------------------------------------
| Response Interceptor
|--------------------------------------------------------------------------
*/

api.interceptors.response.use(
    (response) => {
        /*
         * Perbarui notifikasi setelah terjadi
         * perubahan data layanan.
         */

        if (
            shouldRefreshNotifications(response.config)
        ) {
            window.dispatchEvent(
                new Event(
                    'humas:notifications:refresh'
                )
            );
        }

        /*
         * Sinkronisasi filter dashboard.
         */

        if (
            isDashboardAnalyticsResponse(response)
        ) {
            const params =
                response.config?.params || {};

            window.dispatchEvent(
                new CustomEvent(
                    'humas:dashboard:filters',
                    {
                        detail: {
                            service:
                                params.service || 'all',

                            status:
                                params.status || 'all',

                            start_date:
                                params.start_date || '',

                            end_date:
                                params.end_date || '',
                        },
                    }
                )
            );
        }

        return response;
    },

    /*
    |--------------------------------------------------------------------------
    | Error Handling
    |--------------------------------------------------------------------------
    */

    (error) => {
        if (
            error?.response?.status === 409 &&
            error.response.data?.code === 'SLA_CONFIRM_REQUIRED' &&
            !error.config?.__slaConfirmed
        ) {
            return confirmLateSla(api, error);
        }

        const status =
            error?.response?.status;

        const loginRequest =
            isLoginRequest(error?.config);

        const recoveryRequest =
            isRecoveryRequest(error?.config);

        /*
         * Error pada pemulihan password tidak boleh
         * menyebabkan redirect login otomatis.
         */

        if (loginRequest || recoveryRequest) {
            return Promise.reject(error);
        }

        /*
         * Token Sanctum tidak valid atau
         * sesi login telah berakhir.
         */

        if (status === 401) {

            const requestAuthorization =
                error?.config?.headers?.get?.(
                    'Authorization'
                ) ??
                error?.config?.headers?.Authorization ??
                '';

            const currentToken =
                localStorage.getItem('admin_token');

            if (
                typeof requestAuthorization === 'string' &&
                requestAuthorization.startsWith('Bearer ') &&
                requestAuthorization.slice(7) !== currentToken
            ) {
                return Promise.reject(error);
            }

            clearLocalSession();

            const currentPath =
                window.location.pathname;

            if (currentPath !== '/login') {
                const redirectPath =
                    encodeURIComponent(
                        `${window.location.pathname}${window.location.search}`
                    );

                window.location.replace(
                    `/login?expired=1&from=${redirectPath}`
                );
            }
        }

        return Promise.reject(error);
    }
);

export {
    clearLocalSession,
    getApiBaseUrl,
};

export default api;
