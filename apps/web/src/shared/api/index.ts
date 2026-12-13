/** DB access for server code (route files, entities/<slice>/api). Never import from client components. */
import "server-only";
export { days, districtFilter, idList, rows } from "./db";
