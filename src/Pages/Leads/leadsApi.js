import axios from "axios";

// Change this one line when the API moves
const API_BASE = "https://punchin.runasp.net/api";

// Routes match the controllers:
//   api/Lead      -> LeadCustomer / LeadImport / LeadTask / LeadTaskWork controllers
//   api/LeadGroup -> LeadGroupController ([Route("api/[controller]")])
const LEAD = `${API_BASE}/Lead`;
const GROUP = `${API_BASE}/LeadGroup`;
export const USER_API = `${API_BASE}/User`;

export const errMsg = (e, fallback = "Something went wrong.") =>
  e?.response?.data?.message || e?.message || fallback;

const make = (base) => ({
  get: (path, params) => axios.get(`${base}/${path}`, { params }).then((r) => r.data),
  post: (path, body) => axios.post(`${base}/${path}`, body).then((r) => r.data),
});

export const leadApi = {
  ...make(LEAD),
  // multipart/form-data: companyId, groupId, userId, file, taskId (optional)
  upload: ({ companyId, groupId, userId, file, taskId }) => {
    const fd = new FormData();
    fd.append("companyId", companyId);
    fd.append("groupId", groupId);
    fd.append("userId", userId);
    fd.append("file", file);
    if (taskId) fd.append("taskId", taskId);
    return axios.post(`${LEAD}/ImportLeads`, fd).then((r) => r.data);
  },
};

export const groupApi = make(GROUP);
