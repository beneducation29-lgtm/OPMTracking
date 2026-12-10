import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'vi' | 'en' | 'zh';
const STORAGE_KEY = 'opm_tracking_language_v1';
const dict: Record<string, [string, string]> = {
  'Tổng quan': ['Dashboard', '总览'], 'Lịch CP': ['Checkpoint Calendar', '检查点日历'],
  'Báo cáo & Sheets': ['Reports & Sheets', '报告与表格'], 'Đăng xuất Google': ['Sign out of Google', '退出 Google'],
  'Chào mừng bạn đến với': ['Welcome to', '欢迎使用'], 'Theo dõi': ['Track', '追踪'],
  'tiến độ nhà máy sản xuất': ['manufacturing progress', '制造工厂进度'], 'điện tử': ['electronics', '电子'],
  'Hôm nay:': ['Today:', '今天：'], 'Quá hạn CP': ['Overdue checkpoints', '逾期检查点'],
  'Đến hạn hôm nay': ['Due today', '今天到期'], 'Đã xác nhận check': ['Confirmed checks', '已确认检查'],
  'Đóng cảnh báo': ['Close alert', '关闭提醒'], 'Đánh dấu đã check': ['Mark as checked', '标记为已检查'],
  'Cập nhật chi tiết': ['Update details', '更新详情'], 'Gắn Google Calendar': ['Add to Google Calendar', '添加到 Google 日历'],
  'Mở Lịch CP & Google Calendar': ['Open checkpoint calendar & Google Calendar', '打开检查点日历和 Google 日历'],
  'Tạm ẩn cảnh báo': ['Snooze alert', '暂时隐藏提醒'], 'Xác nhận đã check tất cả': ['Confirm all checked', '确认全部已检查'],
  'Bộ phận:': ['Department:', '部门：'], 'Phụ trách:': ['Owner:', '负责人：'], 'Hạn CP:': ['Checkpoint due:', '检查点截止：'],
  'Mốc kiểm soát:': ['Control point:', '控制节点：'], 'Action mới nhất:': ['Latest action:', '最新行动：'],
  'Đã gắn nhắc lịch': ['Reminder linked', '已关联提醒'], 'Chưa đồng bộ': ['Not synced', '未同步'],
  'Đang kết nối...': ['Connecting...', '正在连接...'], 'Đang kết nối Google...': ['Connecting to Google...', '正在连接 Google...'],
  'Sign in with Google': ['Sign in with Google', '使用 Google 登录'],
  'Vào không gian làm việc cục bộ (chưa đồng bộ Google)': ['Continue to local workspace (not synced)', '进入本地工作区（未同步）'],
  'Tên dự án': ['Project name', '项目名称'], 'Sprint hiện tại': ['Current sprint', '当前冲刺'],
  'Lưu tên dự án': ['Save project name', '保存项目名称'], 'Hủy sửa tên dự án': ['Cancel project edit', '取消编辑项目'],
  'Nhấp để đổi tên dự án & Sprint': ['Click to edit project & sprint', '点击编辑项目和冲刺'],
  'Điều hướng chính': ['Main navigation', '主导航'], 'Điều hướng di động': ['Mobile navigation', '移动导航'],
  'Hủy': ['Cancel', '取消'], 'Xác nhận': ['Confirm', '确认'], 'Đang xử lý...': ['Processing...', '处理中...'],
  'Tìm': ['Search', '搜索'], 'Chọn': ['Select', '选择'], 'Không có dữ liệu': ['No data', '暂无数据'],

  'Gợi ý hành động: ': ['Recommended action: ', '行动建议：'],
  'Bật thông báo CP trên màn hình': ['Enable desktop checkpoint alerts', '启用桌面检查点提醒'],
  'Đã bật thông báo trên màn hình': ['Desktop alerts enabled', '桌面提醒已启用'],
  'Quá hạn: mở escalation ngay, chốt owner và kế hoạch phục hồi trong ngày.': ['Overdue: escalate now; confirm the owner and same-day recovery plan.', '已逾期：立即升级处理，明确负责人并制定当日恢复计划。'],
  'T-1 / T-0: tổ chức CP war-room, xác nhận evidence và người phê duyệt.': ['T-1 / T-0: run a checkpoint war room; confirm evidence and approver.', 'T-1 / T-0：召开检查点专题会，确认证据材料和审批人。'],
  'T-3: pre-review hồ sơ, kiểm tra blocker và xác nhận tiêu chí pass/fail.': ['T-3: pre-review documents, clear blockers, and confirm pass/fail criteria.', 'T-3：预审资料，清除阻塞项并确认通过/失败标准。'],
  'T-7: rà soát phụ thuộc, nguồn lực và tiến độ deliverable với owner.': ['T-7: review dependencies, resources, and deliverables with the owner.', 'T-7：与负责人检查依赖关系、资源和交付进度。'],
  'T-14: xác nhận scope, owner, đầu ra cần nộp và lịch pre-check.': ['T-14: confirm scope, owner, required evidence, and pre-check schedule.', 'T-14：确认范围、负责人、所需交付物和预检查时间。'],

  'Checkpoint quá hạn': ['Overdue checkpoint', '检查点已逾期'],
  'Checkpoint đến hạn hôm nay': ['Checkpoint due today', '检查点今天到期'],
  'Checkpoint còn ': ['Checkpoint in ', '检查点还剩 '],
  ' ngày': [' days', ' 天'],
  'Sức khỏe liên kết công việc': ['Work dependency health', '工作依赖健康度'],
  'liên kết cần rà soát': ['links need review', '个链接需要检查'],
  'Không phát hiện phụ thuộc bị nghẽn': ['No blocked dependencies detected', '未发现阻塞的依赖项'],
  'Các liên kết tiền đề hiện không có lỗi thiếu ID hoặc công việc đang chờ tiền đề chưa hoàn tất.': ['Predecessor links have no missing IDs or tasks waiting on unfinished prerequisites.', '前置任务链接没有缺失 ID，也没有等待未完成前置任务的工作。'],
  'Liên kết tiền đề không còn tồn tại': ['Predecessor link no longer exists', '前置任务链接不存在'],
  'Đang chờ công việc tiền đề hoàn tất': ['Waiting for predecessor to finish', '等待前置任务完成'],
  'Mở công việc': ['Open task', '打开任务'],
  'Còn ': ['Remaining ', '还剩 '],
  'Trễ ': ['Overdue by ', '逾期 '],
  'Tiến độ': ['Progress', '进度'], 'Đầu mục công việc': ['Work item', '工作项'],
  'Ngày bắt đầu': ['Start date', '开始日期'], 'Ngày kết thúc': ['End date', '结束日期'],
  'Người phụ trách': ['Assignee', '负责人'], 'Tìm kiếm': ['Search', '搜索'],
  'Xuất Excel': ['Export Excel', '导出 Excel'], 'Xuất CSV': ['Export CSV', '导出 CSV'],
  'Dự án': ['Project', '项目'], 'Hạng mục': ['Work item', '工作项'],
  'Đã hoàn thành': ['Completed', '已完成'], 'Đang thực hiện': ['In progress', '进行中'],
  'Trễ hạn': ['Delayed', '已延期'], 'Chưa bắt đầu': ['Not started', '未开始'],
  'Rủi ro': ['Risk', '风险'], 'Phân tích': ['Analysis', '分析'], 'Đồng bộ': ['Sync', '同步'],
  'Báo cáo': ['Reports', '报告'], 'Lưu': ['Save', '保存'], 'Xóa': ['Delete', '删除'],
  'Thêm': ['Add', '添加'], 'Sửa': ['Edit', '编辑'], 'Chi tiết': ['Details', '详情'],
  'Trạng thái': ['Status', '状态'], 'Tất cả': ['All', '全部'], 'Mở': ['Open', '打开'],
  'Đóng': ['Close', '关闭'], 'Đã check': ['Checked', '已检查'], 'Chưa check': ['Unchecked', '未检查'],
  'Gợi ý hành động: ': ['Recommended action: ', '行动建议：'],
  'Bật thông báo CP trên màn hình': ['Enable desktop checkpoint alerts', '启用桌面检查点提醒'],
  'Đã bật thông báo trên màn hình': ['Desktop alerts enabled', '桌面提醒已启用'],

  'Tổng quan Tiến độ & Dự đoán rủi ro AI': ['Progress overview & AI risk forecast', '进度总览与 AI 风险预测'],
  'Chỉ số đồng bộ trực tiếp từ WBS Timeline': ['Metrics synced live from the WBS timeline', '指标与 WBS 时间线实时同步'],
  'Tiến độ tổng thể': ['Overall progress', '总体进度'], 'Khối lượng Story Points': ['Story point workload', '故事点工作量'],
  'Checkpoint cận hạn': ['Upcoming checkpoints', '临近检查点'], 'Rủi ro chậm tiến độ (AI)': ['Schedule delay risk (AI)', '进度延期风险（AI）'],
  'hạng mục hoàn tất': ['items completed', '项已完成'], 'Nhấp để mở Timeline chi tiết': ['Click to open detailed timeline', '点击打开详细时间线'],
  'mốc khẩn cấp': ['critical checkpoints', '个紧急检查点'], 'Mở Lịch CP': ['Open checkpoint calendar', '打开检查点日历'],
  'Đã chấm ': ['Assessed ', '已评估 '], ' hạng mục bằng AI': [' items with AI', ' 个工作项'],
  'Nhấn chạy dự đoán để chấm điểm': ['Run the forecast to score tasks', '运行预测以评估任务'],
  'Không thể chạy phân tích AI': ['Unable to run AI analysis', '无法运行 AI 分析'],
  'Tiến độ theo Giai đoạn': ['Progress by phase', '阶段进度'], 'Mở Gantt': ['Open Gantt', '打开甘特图'],
  'Chưa có giai đoạn nào. Hãy thêm giai đoạn ở tab Gantt & WBS.': ['No phases yet. Add a phase in the Gantt & WBS tab.', '尚无阶段。请在甘特图与 WBS 选项卡中添加阶段。'],
  'Cảnh báo Checkpoint cần rà soát': ['Checkpoint alerts requiring review', '需要检查的检查点提醒'],
  'mục trong ngưỡng cảnh báo': ['items in alert window', '项处于提醒范围内'],
  'Cảnh báo toàn màn hình': ['Full-screen alerts', '全屏提醒'],
  'Tất cả Checkpoint trong cửa sổ cảnh báo đều đã được kiểm tra hoặc an toàn.': ['All checkpoints in the alert window are checked or clear.', '提醒范围内的检查点均已检查或状态正常。'],
  'Xác nhận đã check': ['Confirm checked', '确认已检查'], 'Đã check CP': ['Checkpoint checked', '检查点已检查'],
  'Ma trận dự đoán rủi ro trễ hạn (Gemini Decision 1)': ['Schedule delay risk forecast matrix (Gemini Decision 1)', '延期风险预测矩阵（Gemini Decision 1）'],
  'Đánh giá xác suất trễ, thang điểm 0–3 và khuyến nghị hành động': ['Delay probability, 0–3 severity score, and recommended actions', '延期概率、0–3 风险等级及行动建议'],
  'Chưa có kết quả phân tích AI cho phiên làm việc này': ['No AI analysis results for this session yet', '本次工作会话尚无 AI 分析结果'],
  'Nhấn “Chạy dự đoán rủi ro AI” để đánh giá toàn bộ hạng mục chưa hoàn thành.': ['Run “AI risk forecast” to assess all unfinished work items.', '点击“运行 AI 风险预测”以评估所有未完成工作项。'],
  'Xác suất trễ': ['Delay probability', '延期概率'], 'Mức độ rủi ro': ['Risk level', '风险等级'],
  'Hành động đề xuất': ['Recommended action', '建议行动'], 'Độ tin cậy': ['Confidence', '置信度'],

  'Các mục tiến độ': ['Progress items', '进度事项'], '· Hôm nay: ': ['· Today: ', '· 今天：'],
  'Sheet đính kèm': ['attached sheets', '个附件表格'], 'Liên kết Sheets': ['Link Sheets', '关联表格'],
  'Ngưỡng CP:': ['CP alert window:', '检查点提醒范围：'], 'ngày': ['days', '天'],
  'Cảnh báo CP': ['Checkpoint alerts', '检查点提醒'], 'Sáng': ['Day', '白天'], 'Tối': ['Night', '夜间'],
  'Thêm mục': ['Add item', '添加事项'], 'Tiến độ tổng thể': ['Overall progress', '总体进度'],
  'đầu mục': ['work items', '个工作项'], 'Đầu mục': ['Work item', '工作项'],
  'Thêm Giai đoạn / Bộ phận': ['Add phase / department', '添加阶段 / 部门'],
  'Tạo nhóm theo dõi tiến độ thực tế': ['Create a group to track actual progress', '创建实际进度跟踪组'],
  'Đang thực hiện': ['In progress', '进行中'], 'Hoàn thành': ['Completed', '已完成'],
  'Trì hoãn': ['Delayed', '已延期'], 'Chưa bắt đầu': ['Not started', '未开始'],
  'Gantt + Bảng': ['Gantt + Table', '甘特图 + 表格'], 'Bảng Action': ['Action table', '行动表'],
  'Tuần': ['Week', '周'], 'Ngày': ['Day', '天'], 'Thu nhỏ biểu đồ Gantt': ['Collapse Gantt chart', '收起甘特图'],
  'Phóng to biểu đồ Gantt': ['Expand Gantt chart', '展开甘特图'], 'Xóa dữ liệu workspace hiện tại sau khi xác nhận': ['Reset current workspace data after confirmation', '确认后重置当前工作区数据'],
  'Tìm mã, công việc, người phụ trách': ['Search code, task, or assignee', '搜索编号、任务或负责人'],
  'Tìm mã, công việc, người phụ trách...': ['Search code, task, or assignee...', '搜索编号、任务或负责人...'],
  'Lọc theo bộ phận hoặc giai đoạn': ['Filter by department or phase', '按部门或阶段筛选'],
  'Tất cả bộ phận': ['All departments', '所有部门'], 'Chỉ mốc CP': ['Checkpoints only', '仅检查点'],
  'Thu gọn / Mở rộng': ['Collapse / Expand', '收起 / 展开'], 'Cảnh báo Checkpoint': ['Checkpoint alert', '检查点提醒'],
  'Cảnh báo toàn màn hình': ['Full-screen alerts', '全屏提醒'], 'Đã check': ['Checked', '已检查'],
  'Chưa có hạng mục nào trong dự án — 100% số liệu hiển thị theo thực tế': ['No work items in this project — all figures reflect actual data', '项目中暂无工作项 — 所有数据均反映实际情况'],
  'Bắt đầu bằng cách thêm Giai đoạn / Bộ phận, thêm Đầu mục công việc, nhập bảng tính từ Google Sheets, hoặc đồng bộ sự kiện từ Google Calendar thành Checkpoint.': ['Start by adding a phase or department, adding work items, importing a Google Sheet, or syncing Google Calendar events as checkpoints.', '首先添加阶段或部门、工作项，从 Google Sheets 导入，或将 Google 日历事件同步为检查点。'],
  'Thêm Giai đoạn': ['Add phase', '添加阶段'], 'Thêm đầu mục / CP': ['Add work item / checkpoint', '添加工作项 / 检查点'],
  'Nhập từ Google Sheets': ['Import from Google Sheets', '从 Google Sheets 导入'], 'Đồng bộ Google Calendar': ['Sync Google Calendar', '同步 Google 日历'],
  'Chưa có hạng mục nào khớp với bộ lọc hiện tại': ['No work items match the current filters', '没有符合当前筛选条件的工作项'],
  'Điều chỉnh bộ lọc hoặc thêm đầu mục mới để theo dõi trên biểu đồ Gantt.': ['Adjust filters or add a work item to track it on the Gantt chart.', '调整筛选条件或添加工作项以在甘特图中跟踪。'],
  'Xóa bộ lọc': ['Clear filters', '清除筛选'], 'Hạng mục & Bộ phận': ['Work items & departments', '工作项与部门'],
  'Nhấp vào thanh tiến độ hoặc dòng công việc để cập nhật': ['Click a progress bar or task row to update', '点击进度条或任务行进行更新'],
  'Bảng Tình trạng & Action từng đầu mục': ['Status & action by work item', '各工作项状态与行动'],
  'Kiểm tra Checkpoint & Đặt lịch': ['Review checkpoints & schedule', '检查点审核与排期'],
  'Làm mới Calendar': ['Refresh calendar', '刷新日历'], 'Kết nối Google Account & Calendar': ['Connect Google Account & Calendar', '连接 Google 账户和日历'],
  'Chưa kết nối tài khoản Google Calendar': ['Google Calendar account not connected', '尚未连接 Google 日历账户'],
  'Áp dụng lịch': ['Apply calendar', '应用日历'], 'Đẩy CP chưa có lịch': ['Add unscheduled checkpoints', '添加尚未排期的检查点'],
  'Nhập sự kiện thành CP': ['Import events as checkpoints', '将事件导入为检查点'],
  'Tháng trước': ['Previous month', '上个月'], 'Tháng sau': ['Next month', '下个月'],
  'Cận hạn': ['Due soon', '即将到期'], 'Tất cả Checkpoint': ['All checkpoints', '所有检查点'],
  'Quá hạn': ['Overdue', '已逾期'], 'Đến hạn hôm nay': ['Due today', '今天到期'],
  'Đánh dấu đã check': ['Mark as checked', '标记为已检查'], 'Đưa lên Google Calendar': ['Add to Google Calendar', '添加到 Google 日历'],
  'Cập nhật lịch': ['Update calendar', '更新日历'], 'Gỡ lịch': ['Remove calendar link', '移除日历关联'],
  'Sự kiện Google Calendar': ['Google Calendar events', 'Google 日历事件'], 'Đã là CP': ['Already a checkpoint', '已是检查点'],
  'Nhập thành CP': ['Import as checkpoint', '导入为检查点'],
  'Báo cáo số liệu thực tế, Excel & Đồng bộ Google Workspace': ['Actual data reports, Excel & Google Workspace sync', '实际数据报告、Excel 与 Google Workspace 同步'],
  'Tải Excel (.xlsx)': ['Download Excel (.xlsx)', '下载 Excel (.xlsx)'], 'Tạo nhận xét AI': ['Generate AI commentary', '生成 AI 分析'],
  'Trung tâm đồng bộ tài khoản Google (Sheets · Drive · Calendar)': ['Google account sync center (Sheets · Drive · Calendar)', 'Google 账户同步中心（Sheets · Drive · Calendar）'],
  'Google Sheets liên kết': ['Linked Google Sheets', '已关联 Google Sheets'], 'Chưa liên kết Google Sheet': ['No Google Sheet linked', '尚未关联 Google Sheet'],
  'Chờ kết nối Google': ['Waiting for Google connection', '等待连接 Google'], 'Cho phép chọn tab, xem trước dòng và đồng bộ 2 chiều': ['Choose tabs, preview rows, and sync both ways', '选择工作表、预览行并双向同步'],
  'Google Calendar (Tháng này)': ['Google Calendar (this month)', 'Google 日历（本月）'],
  'Báo cáo số liệu thực tế': ['Actual data report', '实际数据报告'], 'Ngày chốt:': ['As of:', '截至日期：'],
  'Tiến độ thực tế': ['Actual progress', '实际进度'], 'Story Points thực tế': ['Actual story points', '实际故事点'],
  'Hạng mục quá hạn': ['Overdue work items', '逾期工作项'], 'Chi tiết theo Giai đoạn (WBS thực tế)': ['Details by phase (actual WBS)', '按阶段查看详情（实际 WBS）'],
  'Chưa có giai đoạn nào trong dự án. Thêm Giai đoạn tại Gantt & WBS hoặc nhập từ Google Sheet để hệ thống tổng hợp số liệu thực tế.': ['No phases in this project. Add a phase in Gantt & WBS or import a Google Sheet to build the actual report.', '项目中没有阶段。请在 Gantt & WBS 中添加阶段或导入 Google Sheet 以生成实际报告。'],
  'Khối lượng theo Người phụ trách': ['Workload by assignee', '按负责人统计工作量'], 'Chưa có hạng mục nào được phân công.': ['No work items have been assigned.', '尚未分配任何工作项。'],
  'Đối soát Checkpoint & Google Calendar': ['Checkpoint & Google Calendar reconciliation', '检查点与 Google 日历核对'],
  'Chưa có Checkpoint nào. Bạn có thể tạo Checkpoint hoặc nhập sự kiện từ tab Lịch CP.': ['No checkpoints yet. Create one or import events from the Checkpoint Calendar tab.', '暂无检查点。您可以创建检查点，或从检查点日历选项卡导入事件。'],
  'Liên kết & Đồng bộ Google Sheets': ['Google Sheets linking & sync', 'Google Sheets 关联与同步'],
  'Tạo & Liên kết': ['Create & link', '创建并关联'], 'Kiểm tra Sheet': ['Check Sheet', '检查表格'],
  'Mở Sheet': ['Open Sheet', '打开表格'], 'Chọn tab trong bảng tính': ['Select a spreadsheet tab', '选择电子表格工作表'],
  'Nhập dữ liệu từ Sheet': ['Import data from Sheet', '从表格导入数据'], 'Ghi Timeline lên tab': ['Write timeline to tab', '将时间线写入工作表'],
  'Xuất tab BaoCao_ThucTe': ['Export BaoCao_ThucTe tab', '导出 BaoCao_ThucTe 工作表'],
  'Chọn bảng tính từ Google Drive': ['Choose a spreadsheet from Google Drive', '从 Google Drive 选择电子表格'],
  'Tìm Google Sheet trên Drive...': ['Search Google Sheets in Drive...', '在 Drive 中搜索 Google Sheets...'],
  'Tệp Drive gần đây': ['Recent Drive files', '最近的 Drive 文件'], 'Chọn': ['Select', '选择'],
  'Link Google Sheet đính kèm theo từng đầu mục': ['Google Sheet links attached to each work item', '各工作项关联的 Google Sheet'],
  'Mã / WBS': ['Code / WBS', '编号 / WBS'], 'Google Sheet đính kèm': ['Attached Google Sheet', '关联的 Google Sheet'],
  'Cấp độ & Phân loại': ['Level & category', '级别与分类'], 'Liên kết thuộc Mục to (Nhóm tiến độ / Bộ phận)': ['Parent phase link (progress group / department)', '所属阶段（进度组 / 部门）'],
  'Tạo nhanh Mục to và liên kết ngay:': ['Quick-create a parent phase and link it now:', '快速创建上级阶段并立即关联：'],
  'Mã đầu mục': ['Work item code', '工作项编号'], 'Tên đầu mục công việc không được để trống.': ['Work item name is required.', '工作项名称不能为空。'],
  'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.': ['End date must be on or after the start date.', '结束日期必须晚于或等于开始日期。'],
  'Tên Mục to mới': ['New parent phase name', '新上级阶段名称'], 'Bộ phận Mục to mới': ['New parent department', '新上级部门'],
  'Người phụ trách Mục to mới': ['New parent assignee', '新上级负责人'], 'Mục to mới': ['New parent phase', '新上级阶段'],
  'Tạo & liên kết Mục to': ['Create & link parent phase', '创建并关联上级阶段'],
  'Ngày bắt đầu': ['Start date', '开始日期'], 'Ngày kết thúc / Hạn CP': ['End date / checkpoint due date', '结束日期 / 检查点截止日期'],
  'Tiến độ hoàn thành': ['Completion progress', '完成进度'], 'Trạng thái': ['Status', '状态'],
  'Chờ duyệt CP': ['Awaiting checkpoint approval', '等待检查点审批'], 'Trì hoãn / Vướng mắc': ['Delayed / Blocked', '延期 / 受阻'],
  'Đánh dấu là Mốc Kiểm Soát (CP) — Bật cảnh báo khi gần tới hạn': ['Mark as a checkpoint (CP) — enable due-date alerts', '标记为检查点（CP）— 启用临近截止提醒'],
  'Nhãn mốc CP (hiển thị trên Timeline)': ['Checkpoint label (shown on timeline)', '检查点标签（显示在时间线上）'],
  'Ngày Checkpoint': ['Checkpoint date', '检查点日期'], 'Đã check hạng mục CP': ['Checkpoint item checked', '检查点已检查'],
  'Tình trạng / Action mới nhất (đẩy lên trên cùng)': ['Latest status / action (shown first)', '最新状态 / 行动（置顶显示）'],
  'Sửa toàn bộ lịch sử': ['Edit full history', '编辑完整历史'], 'Áp dụng chỉnh sửa': ['Apply changes', '应用更改'],
  'Đẩy lên đầu': ['Move to top', '置顶'], 'Chưa có cập nhật Action nào. Nhập ghi chú ở trên và bấm “Đẩy lên đầu”.': ['No action updates yet. Enter a note above and click “Move to top”.', '暂无行动更新。请在上方输入备注并点击“置顶”。'],
  'Link Google Sheet đính kèm đầu mục': ['Google Sheet linked to this work item', '关联到此工作项的 Google Sheet'],
  'Dùng Sheet dự án': ['Use project Sheet', '使用项目表格'], 'Gỡ link': ['Remove link', '移除链接'],
  'Tiền đề': ['Predecessors', '前置任务'], 'Không có': ['None', '无'],
  'Đồng bộ Google Workspace': ['Sync Google Workspace', '同步 Google Workspace'], 'Đặt lịch nhắc Calendar': ['Schedule Calendar reminder', '安排日历提醒'],
  'Đẩy sang Google Tasks': ['Send to Google Tasks', '发送到 Google Tasks'],
  'Xóa đầu mục': ['Delete work item', '删除工作项'], 'Lưu cập nhật': ['Save changes', '保存更改'],
  'Quá hạn CP': ['Overdue checkpoints', '逾期检查点'], 'Sắp tới': ['Upcoming', '即将到来'],
  'Bạn có thể mở Lịch CP để xem toàn bộ lịch trình tháng và đồng bộ với Google Calendar.': ['Open the checkpoint calendar to review the month and sync with Google Calendar.', '打开检查点日历查看整月安排并同步到 Google 日历。'],
  'Hạn CP:': ['Checkpoint due:', '检查点截止：'], 'Bộ phận:': ['Department:', '部门：'], 'Phụ trách:': ['Assignee:', '负责人：'],
  'Chưa giao': ['Unassigned', '未分配'], 'Đã gắn nhắc lịch': ['Reminder linked', '已关联提醒'],
  'Chưa đồng bộ': ['Not synced', '未同步'], 'Mốc kiểm soát:': ['Control point:', '控制节点：'],
  'Action mới nhất:': ['Latest action:', '最新行动：'], 'Xác nhận đã check tất cả': ['Confirm all checked', '确认全部已检查'],
  'Đóng bảng chi tiết hạng mục': ['Close work item details', '关闭工作项详情'],
  'Tên dự án': ['Project name', '项目名称'], 'Sprint hiện tại': ['Current sprint', '当前冲刺'],
  'Đăng xuất Google': ['Sign out of Google', '退出 Google'], 'Đã đăng xuất.': ['Signed out.', '已退出登录。'],
  'Đã đăng nhập': ['Signed in', '已登录'], 'Kết nối Google': ['Connect Google', '连接 Google'],
  'Không tải được dữ liệu Google Calendar.': ['Could not load Google Calendar data.', '无法加载 Google 日历数据。'],
  'Không tải được tệp từ Google Drive.': ['Could not load files from Google Drive.', '无法从 Google Drive 加载文件。'],
  'Không đọc được thông tin Google Sheet.': ['Could not read Google Sheet information.', '无法读取 Google Sheet 信息。'],
  'Link Google Sheet không hợp lệ.': ['Invalid Google Sheet link.', 'Google Sheet 链接无效。'],
  'Thao tác thất bại.': ['Action failed.', '操作失败。'],
  'Đã bật thông báo CP trên màn hình.': ['Desktop checkpoint alerts enabled.', '已启用桌面检查点提醒。'],
  'Bạn chưa cấp quyền thông báo cho trình duyệt.': ['You have not granted browser notification permission.', '您尚未授予浏览器通知权限。'],
};
function tx(s: string, lang: AppLanguage): string {
  if (lang === 'vi' || !s.trim()) return s;
  if (dict[s.trim()]) return dict[s.trim()][lang === 'en' ? 0 : 1];
  let out = s;
  for (const key of Object.keys(dict).sort((a,b)=>b.length-a.length)) {
    if (out.includes(key)) out = out.split(key).join(dict[key][lang === 'en' ? 0 : 1]);
  }
  if (lang === 'en') return out.replace(/Còn (\\d+) ngày/g, '$1 days remaining').replace(/Quá hạn (\\d+) ngày/g, '$1 days overdue');
  return out.replace(/Còn (\\d+) ngày/g, '还剩 $1 天').replace(/Quá hạn (\\d+) ngày/g, '已逾期 $1 天');
}
const Ctx = createContext<{language:AppLanguage;setLanguage:(v:AppLanguage)=>void}|null>(null);
export function LanguageProvider({children}:{children:React.ReactNode}) {
 const [language,setLanguageState]=useState<AppLanguage>(()=>{try{const v=localStorage.getItem(STORAGE_KEY);return v==='en'||v==='zh'?v:'vi';}catch{return 'vi';}});
 const setLanguage=(v:AppLanguage)=>{setLanguageState(v);try{localStorage.setItem(STORAGE_KEY,v);}catch{} document.documentElement.lang=v==='zh'?'zh-CN':v;};
 useEffect(()=>{document.documentElement.lang=language==='zh'?'zh-CN':language;},[language]);
 const value=useMemo(()=>({language,setLanguage}),[language]);
 return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function translateText(value:string,language:AppLanguage){return tx(value,language);}
export function useLanguage(){const v=useContext(Ctx);if(!v)throw new Error('LanguageProvider missing');return v;}
const TRANSLATABLE_PROPS = new Set(['placeholder','title','aria-label','alt','label','description','helperText','emptyLabel']);
function mapConfig(value:unknown,lang:AppLanguage,key=''):unknown {
 if(typeof value==='string') return TRANSLATABLE_PROPS.has(key) || key==='label' || key==='description' ? tx(value,lang) : value;
 if(Array.isArray(value)) return value.map((item)=>mapConfig(item,lang,key));
 if(value && typeof value==='object' && !React.isValidElement(value)) {
   const out:Record<string,unknown>={};
   for(const [childKey,child] of Object.entries(value as Record<string,unknown>)) {
     out[childKey]=['label','description','title','placeholder','helperText'].includes(childKey)
       ? (typeof child==='string'?tx(child,lang):mapConfig(child,lang,childKey))
       : mapConfig(child,lang,childKey);
   }
   return out;
 }
 return value;
}
function mapNode(node:React.ReactNode,lang:AppLanguage):React.ReactNode {
 if(typeof node==='string')return tx(node,lang);
 if(node==null||typeof node==='number'||typeof node==='boolean')return node;
 if(Array.isArray(node))return node.map((n,i)=><React.Fragment key={i}>{mapNode(n,lang)}</React.Fragment>);
 if(React.isValidElement(node)){
   const p=node.props as Record<string,unknown>;
   const next:Record<string,unknown>={};
   for(const [k,v] of Object.entries(p)) {
     if(k==='children') next.children=mapNode(v as React.ReactNode,lang);
     else if(TRANSLATABLE_PROPS.has(k) && typeof v==='string') next[k]=tx(v,lang);
     else if(['options','items'].includes(k)) next[k]=mapConfig(v,lang,k);
   }
   return React.cloneElement(node,next);
 }
 return node;
}
export function Localized({children}:{children:React.ReactNode}){const {language}=useLanguage();return <>{mapNode(children,language)}</>;}
