package com.jc2001.campustrade.service.impl;
import com.jc2001.campustrade.service.*;
import com.jc2001.campustrade.service.governance.*;
import com.jc2001.campustrade.repository.*;
import com.jc2001.campustrade.common.*;
import com.jc2001.campustrade.common.PageResult;
import com.jc2001.campustrade.dto.request.*;
import com.jc2001.campustrade.dto.response.*;
import java.time.Instant;
import java.util.*;
import java.util.function.Supplier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.jc2001.campustrade.service.governance.Slice4Support.*;
@Service public class AdminServiceImpl implements AdminService {
    private final Slice4Support s;
    private final GovernanceViews v;
    private final GovernanceActions actions;
    private final IdempotencyService idem;
    private final PenaltyRepository penalties;
    private final AppealRepository appeals;
    private final ReportRepository reports;
    private final ItemService items;
    private final DomainEvents events;
    public AdminServiceImpl(Slice4Support s,GovernanceViews v,GovernanceActions actions,IdempotencyService idem,PenaltyRepository penalties,AppealRepository appeals,ReportRepository reports,ItemService items,DomainEvents events) {
        this.s=s;
        this.v=v;
        this.actions=actions;
        this.idem=idem;
        this.penalties=penalties;
        this.appeals=appeals;
        this.reports=reports;
        this.items=items;
        this.events=events;
    }
    private <T>T write(String key,String endpoint,Long id,Object body,Class<T> type,Supplier<T> f) {
        return key==null?f.get():idem.execute(s.uid(),key,endpoint,Arrays.asList(id,body),type,f);
    }
    private void filter(StringBuilder q,List<Object> a,String col,Object value) {
        if(value!=null) {
            q.append(" AND ").append(col).append("=?");
            a.add(value instanceof Enum<?>?((Enum<?>)value).name():value);
        }
    }
    public PageResult<AdminUserSummary> adminSearchUsers(Integer page,Integer size,String keyword,Long userId,UserStatus status) {
        s.requireAdmin();
        StringBuilder w=new StringBuilder(" WHERE 1=1");
        List<Object>a=new ArrayList<>();
        filter(w,a,"id",userId);
        filter(w,a,"status::text",status);
        if(keyword!=null&&!keyword.isBlank()) {
            w.append(" AND (username ILIKE ? OR nickname ILIKE ? OR id::text=?)");
            a.add("%"+keyword+"%");
            a.add("%"+keyword+"%");
            a.add(keyword);
        }
        return s.paginate("SELECT * FROM users",w.toString(),a,page,size,r->s.user(number(r,"id")));
    }
    public AdminUserDetail adminGetUserDetail(Long userId) {
        s.requireAdmin();
        AdminUserDetail d=new AdminUserDetail();
        d.setUser(s.user(userId));
        d.setItemsInSale(items.list(0,100,null,null,null,null,null,null,null,null,userId,null,null).getContent());
        List<Penalty> p=new ArrayList<>();
        for(Map<String,Object>r:s.jdbc.queryForList("SELECT * FROM penalties WHERE target_user_id=? ORDER BY id DESC",userId))p.add(v.penalty(r));
        d.setPenalties(p);
        List<Report> rs=new ArrayList<>();
        for(Map<String,Object>r:s.jdbc.queryForList("SELECT r.* FROM reports r JOIN items i ON i.id=r.item_id WHERE r.reporter_id=? OR i.seller_id=? ORDER BY r.id DESC",userId,userId))rs.add(v.report(r));
        d.setReports(rs);
        List<Appeal> as=new ArrayList<>();
        for(Map<String,Object>r:s.jdbc.queryForList("SELECT * FROM appeals WHERE appellant_id=? ORDER BY id DESC",userId))as.add(v.appeal(r));
        d.setAppeals(as);
        return d;
    }
    @Transactional public Penalty adminBanUser(Long userId,String key,BanUserRequest body) {
        Long actor=s.requireAdmin();
        String why=reason(body==null?null:body.getReason(),255);
        return write(key,"adminBanUser",userId,body,Penalty.class,()->actions.ban(userId,actor,why));
    }
    public PageResult<Penalty> adminListUserPenalties(Long userId,Integer page,Integer size,PenaltyType type,PenaltyStatus status) {
        s.requireAdmin();
        s.user(userId);
        return penaltyPage(page,size,userId,type,status,null,null);
    }
    public PageResult<Penalty> adminListPenalties(Integer page,Integer size,Long userId,PenaltyType type,PenaltyStatus status,Instant from,Instant to) {
        s.requireAdmin();
        return penaltyPage(page,size,userId,type,status,from,to);
    }
    private PageResult<Penalty> penaltyPage(Integer page,Integer size,Long userId,PenaltyType type,PenaltyStatus status,Instant from,Instant to) {
        StringBuilder w=new StringBuilder(" WHERE 1=1");
        List<Object>a=new ArrayList<>();
        filter(w,a,"target_user_id",userId);
        filter(w,a,"penalty_type::text",type);
        filter(w,a,"status::text",status);
        if(from!=null) {
            w.append(" AND created_at>=?");
            a.add(java.sql.Timestamp.from(from));
        }
        if(to!=null) {
            w.append(" AND created_at<=?");
            a.add(java.sql.Timestamp.from(to));
        }
        if(from!=null&&to!=null&&from.isAfter(to))throw new DomainException(ErrorCode.VALIDATION_ERROR);
        return s.paginate("SELECT * FROM penalties",w.toString(),a,page,size,v::penalty);
    }
    @Transactional public Penalty adminLiftPenalty(Long id,String key,LiftPenaltyRequest body) {
        Long actor=s.requireAdmin();
        String why=reason(body==null?null:body.getReason(),255);
        return write(key,"adminLiftPenalty",id,body,Penalty.class,()-> {
            if(!actions.finish(id,actor,"ADMIN_MANUAL",why,false))throw new DomainException(ErrorCode.GOVERNANCE_PENALTY_ALREADY_RESOLVED);actions.closePendingAppeal(id,actor,"处罚已由管理员解除："+why);return v.penalty(penalties.row(id,false));
        }
        );
    }
    @Transactional public TakedownItemResponse adminTakedownItem(Long item,String key,TakedownItemRequest body) {
        Long actor=s.requireAdmin();
        String why=reason(body==null?null:body.getReason(),255);
        return write(key,"adminTakedownItem",item,body,TakedownItemResponse.class,()->actions.takedown(item,actor,why));
    }
    @Transactional public ItemDetail adminRestoreItem(Long item,String key,RestoreItemRequest body) {
        Long actor=s.requireAdmin();
        String why=reason(body==null?null:body.getReason(),255);
        String to=body.getRestoreTo()==null?"IN_SALE":body.getRestoreTo();
        if(!Arrays.asList("IN_SALE","OFF_SHELF").contains(to))throw new DomainException(ErrorCode.VALIDATION_ERROR);
        return write(key,"adminRestoreItem",item,body,ItemDetail.class,()->actions.restore(item,actor,why,to));
    }
    public PageResult<Appeal> adminListAppeals(Integer page,Integer size,AppealStatus status) {
        s.requireAdmin();
        return appealPage(page,size,null,status);
    }
    private PageResult<Appeal> appealPage(Integer page,Integer size,Long uid,AppealStatus status) {
        StringBuilder w=new StringBuilder(" WHERE 1=1");
        List<Object>a=new ArrayList<>();
        filter(w,a,"appellant_id",uid);
        filter(w,a,"status::text",status);
        return s.paginate("SELECT * FROM appeals",w.toString(),a,page,size,v::appeal);
    }
    @Transactional public Appeal createAppeal(Long id,String key,CreateAppealRequest body) {
        Long uid=s.uid();
        String why=reason(body==null?null:body.getReason(),1000);
        return write(key,"createAppeal",id,body,Appeal.class,()-> {
            Map<String,Object> p=penalties.row(id,false);if(!uid.equals(number(p,"target_user_id")))throw new DomainException(ErrorCode.FORBIDDEN); p=actions.lockPenalty(id);if(s.jdbc.queryForObject("SELECT count(*) FROM appeals WHERE penalty_id=?",Long.class,id)>0)throw new DomainException(ErrorCode.APPEAL_ALREADY_EXISTS); if(!"ACTIVE".equals(text(p,"status"))||!instant(p.get("ends_at")).isAfter(Instant.now()))throw new DomainException(ErrorCode.APPEAL_PENALTY_NOT_ACTIVE); int n=s.jdbc.update("UPDATE penalties SET status='APPEALING',version=version+1,updated_by=? WHERE id=? AND status='ACTIVE' AND now()<ends_at",uid,id);if(n!=1)throw new DomainException(ErrorCode.APPEAL_PENALTY_NOT_ACTIVE); Long aid=s.jdbc.queryForObject("INSERT INTO appeals(penalty_id,appellant_id,reason,created_by) VALUES (?,?,?,?) RETURNING id",Long.class,id,uid,why,uid); List<Long> admins=s.jdbc.queryForList("SELECT id FROM users WHERE role='ADMIN'",Long.class);events.send("APPEAL_SUBMITTED","APPEAL",aid,uid,"once","有新的处罚申诉待处理",admins.toArray(new Long[0]));return v.appeal(appeals.row(aid,false));
        }
        );
    }
    public PageResult<Appeal> listMyAppeals(Integer page,Integer size) {
        return appealPage(page,size,s.uid(),null);
    }
    public PageResult<Penalty> listMyPenalties(Integer page,Integer size) {
        return penaltyPage(page,size,s.uid(),null,null,null,null);
    }
    @Transactional public Appeal adminResolveAppeal(Long id,String key,ResolveAppealRequest body) {
        Long actor=s.requireAdmin();
        String note=reason(body==null?null:body.getNote(),1000);
        if(!Arrays.asList("APPROVED","REJECTED").contains(body.getDecision()))throw new DomainException(ErrorCode.VALIDATION_ERROR);
        return write(key,"adminResolveAppeal",id,body,Appeal.class,()-> {
            Map<String,Object> a=appeals.row(id,false);Long pid=number(a,"penalty_id");Map<String,Object> p=actions.lockPenalty(pid);a=appeals.row(id,true); if(!"SUBMITTED".equals(text(a,"status")))throw new DomainException(ErrorCode.APPEAL_ALREADY_RESOLVED); if(!"APPEALING".equals(text(p,"status")))throw new DomainException(ErrorCode.GOVERNANCE_PENALTY_ALREADY_RESOLVED); // Expiry wins at its exact boundary; a late approval never resurrects a penalty.
            if(!instant(p.get("ends_at")).isAfter(Instant.now())) {
                actions.finish(pid,null,"SYSTEM_EXPIRY","处罚已到期，申诉自动结案",true);actions.closePendingAppeal(pid,null,"处罚已到期，申诉自动结案（不视为申诉通过）");return v.appeal(appeals.row(id,false));
            }
            if("APPROVED".equals(body.getDecision())) {
                if(!actions.finish(pid,actor,"APPEAL_APPROVED",note.substring(0,Math.min(255,note.length())),false))throw new DomainException(ErrorCode.GOVERNANCE_PENALTY_ALREADY_RESOLVED);
            }
            else s.jdbc.update("UPDATE penalties SET status='ACTIVE',version=version+1,updated_by=? WHERE id=? AND status='APPEALING'",actor,pid); int n=s.jdbc.update("UPDATE appeals SET status=?::appeal_status,handler_id=?,resolution_note=?,resolved_at=now(),version=version+1,updated_by=? WHERE id=? AND status='SUBMITTED'",body.getDecision(),actor,note,actor,id);if(n!=1)throw new DomainException(ErrorCode.APPEAL_ALREADY_RESOLVED); actions.audit(actor,"APPEAL_RESOLVE","APPEAL",id,note,Map.of("status","SUBMITTED"),Map.of("status",body.getDecision(),"note",note));events.send("APPEAL_RESOLVED","APPEAL",id,actor,"once",note.substring(0,Math.min(500,note.length())),number(a,"appellant_id"));return v.appeal(appeals.row(id,false));
        }
        );
    }
    public PageResult<Report> adminListReports(Integer page,Integer size,ReportStatus status,Long itemId) {
        s.requireAdmin();
        StringBuilder w=new StringBuilder(" WHERE 1=1");
        List<Object>a=new ArrayList<>();
        filter(w,a,"status::text",status==null?ReportStatus.PENDING:status);
        filter(w,a,"item_id",itemId);
        return s.paginate("SELECT * FROM reports",w.toString(),a,page,size,v::report);
    }
    @Transactional public Report adminHandleReport(Long id,String key,HandleReportRequest body) {
        Long actor=s.requireAdmin();
        String note=reason(body==null?null:body.getNote(),255);
        if(!Arrays.asList("HANDLED","DISMISSED").contains(body.getStatus()))throw new DomainException(ErrorCode.VALIDATION_ERROR);
        return write(key,"adminHandleReport",id,body,Report.class,()-> {
            Map<String,Object> r=reports.row(id,true);if(!"PENDING".equals(text(r,"status")))throw new DomainException(ErrorCode.REPORT_ALREADY_HANDLED); int n=s.jdbc.update("UPDATE reports SET status=?::report_status,handled_by=?,handled_at=now(),handle_note=?,version=version+1,updated_by=? WHERE id=? AND status='PENDING'",body.getStatus(),actor,note,actor,id);if(n!=1)throw new DomainException(ErrorCode.REPORT_ALREADY_HANDLED); actions.audit(actor,"REPORT_HANDLE","REPORT",id,note,Map.of("status","PENDING"),Map.of("status",body.getStatus()));events.send("REPORT_HANDLED","REPORT",id,actor,"once",note,number(r,"reporter_id"));return v.report(reports.row(id,false));
        }
        );
    }
    public PageResult<AuditLog> adminListAuditLogs(Integer page,Integer size,String targetType,Long targetId,Long actor,String action) {
        s.requireAdmin();
        StringBuilder w=new StringBuilder(" WHERE 1=1");
        List<Object>a=new ArrayList<>();
        filter(w,a,"target_type",targetType);
        filter(w,a,"target_id",targetId);
        filter(w,a,"actor_id",actor);
        filter(w,a,"action",action);
        return s.paginate("SELECT * FROM audit_logs",w.toString(),a,page,size,v::audit);
    }
    public List<Object> adminListDictionary(String type) {
        s.requireAdmin();
        String table;
        switch(type) {
            case "CATEGORIES":table="categories";
            break;
            case "ITEM_CONDITIONS":table="item_conditions";
            break;
            case "TRADE_ZONES":table="trade_zones";
            break;
            case "PICKUP_POINTS":table="pickup_points";
            break;
            default:throw new DomainException(ErrorCode.VALIDATION_ERROR);
        }
        List<Object> out=new ArrayList<>();
        for(Map<String,Object> row:s.jdbc.queryForList("SELECT * FROM "+table+" ORDER BY sort_order,id")) {
            Map<String,Object>d=new LinkedHashMap<>();
            for(Map.Entry<String,Object>e:row.entrySet()) {
                if(Arrays.asList("created_by","updated_by","created_at","updated_at").contains(e.getKey()))continue;
                String key=e.getKey();
                java.util.regex.Matcher m=java.util.regex.Pattern.compile("_([a-z])").matcher(key);
                StringBuffer b=new StringBuffer();
                while(m.find())m.appendReplacement(b,m.group(1).toUpperCase());
                m.appendTail(b);
                Object value=e.getValue();
                d.put(b.toString(),value!=null&&value.getClass().getName().endsWith("PGobject")?value.toString():value);
            }
            out.add(d);
        }
        return out;
    }
}
