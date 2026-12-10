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
function mapNode(node:React.ReactNode,lang:AppLanguage):React.ReactNode {
 if(typeof node==='string')return tx(node,lang);
 if(node==null||typeof node==='number'||typeof node==='boolean')return node;
 if(Array.isArray(node))return node.map((n,i)=><React.Fragment key={i}>{mapNode(n,lang)}</React.Fragment>);
 if(React.isValidElement(node)){const p=node.props as Record<string,unknown>;const next:Record<string,unknown>={};for(const [k,v] of Object.entries(p)){if(k==='children')next.children=mapNode(v as React.ReactNode,lang);else if(typeof v==='string'&&['placeholder','title','aria-label','alt'].includes(k))next[k]=tx(v,lang);}return React.cloneElement(node,next);}
 return node;
}
export function Localized({children}:{children:React.ReactNode}){const {language}=useLanguage();return <>{mapNode(children,language)}</>;}
