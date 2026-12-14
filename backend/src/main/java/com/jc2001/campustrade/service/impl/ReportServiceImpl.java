package com.jc2001.campustrade.service.impl;
import com.jc2001.campustrade.service.*;
import com.jc2001.campustrade.service.governance.*;
import com.jc2001.campustrade.repository.ReportRepository;
import com.jc2001.campustrade.common.*;
import com.jc2001.campustrade.common.PageResult;
import com.jc2001.campustrade.dto.request.CreateReportRequest;
import com.jc2001.campustrade.dto.response.Report;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.jc2001.campustrade.service.governance.Slice4Support.*;
@Service public class ReportServiceImpl implements ReportService {
    private final Slice4Support s;
    private final GovernanceViews v;
    private final ReportRepository reports;
    private final IdempotencyService idem;
    public ReportServiceImpl(Slice4Support s,GovernanceViews v,ReportRepository reports,IdempotencyService idem) {
        this.s=s;
        this.v=v;
        this.reports=reports;
        this.idem=idem;
    }
    @Transactional public Report reportItem(Long item,String key,CreateReportRequest body) {
        return submitReport(item,key,body).getReport();
    }
    @Transactional public Submission submitReport(Long item,String key,CreateReportRequest body) {
        Long uid=s.uid();
        return key==null?submit(item,uid,body):idem.execute(uid,key,"reportItem",Arrays.asList(item,body),Submission.class,()->submit(item,uid,body));
    }
    private Submission submit(Long item,Long uid,CreateReportRequest body) {
        Map<String,Object> it=s.row("items",item,ErrorCode.ITEM_NOT_FOUND,false);
        if(it.get("deleted_at")!=null)throw new DomainException(ErrorCode.ITEM_NOT_FOUND);
        if(uid.equals(number(it,"seller_id")))throw new DomainException(ErrorCode.REPORT_OWN_ITEM_NOT_ALLOWED);
        if(body==null||body.getReason()==null)throw new DomainException(ErrorCode.VALIDATION_REASON_REQUIRED);
        length(body.getDetail(),500);
        List<Long> ids=s.jdbc.queryForList("INSERT INTO reports(reporter_id,item_id,reason,detail,created_by) VALUES (?,?,?::report_reason,?,?) ON CONFLICT (reporter_id,item_id) WHERE status='PENDING' DO NOTHING RETURNING id",Long.class,uid,item,body.getReason().name(),body.getDetail(),uid);
        Submission r=new Submission();
        r.setDuplicate(ids.isEmpty());
        // A pending duplicate may have been handled between INSERT and SELECT.
        // Preserve that existing record instead of failing when its status changes.
        Long id=ids.isEmpty()?s.jdbc.queryForObject("SELECT id FROM reports WHERE reporter_id=? AND item_id=? ORDER BY id DESC LIMIT 1",Long.class,uid,item):ids.get(0);
        r.setReport(v.report(reports.row(id,false)));
        return r;
    }
    public PageResult<Report> listMyReports(Integer page,Integer size) {
        return s.paginate("SELECT * FROM reports"," WHERE reporter_id=?",List.of(s.uid()),page,size,v::report);
    }
    public Report getMyReport(Long id) {
        Long uid=s.uid();
        Map<String,Object>r=reports.row(id,false);
        if(!uid.equals(number(r,"reporter_id"))&&!s.admin())throw new DomainException(ErrorCode.FORBIDDEN);
        return v.report(r);
    }
}
