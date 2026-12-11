package com.jc2001.campustrade.repository;
import com.jc2001.campustrade.entity.AuditLogEntity;
import com.jc2001.campustrade.common.ErrorCode;
import com.jc2001.campustrade.service.governance.Slice4Support;
import java.util.Map;
import org.springframework.stereotype.Repository;
@Repository public class AuditLogRepository {
    private final Slice4Support support;
    public AuditLogRepository(Slice4Support support) {
        this.support=support;
    }
    public Map<String,Object> row(Long id,boolean lock) {
        return support.row("audit_logs",id,ErrorCode.NOT_FOUND,lock);
    }
    public AuditLogEntity findById(Long id) {
        return support.dto(row(id,false),AuditLogEntity.class);
    }
    public void append(Long actor,String action,String type,Long id,String reason,Object before,Object after) {
        support.jdbc.update("INSERT INTO audit_logs(actor_id,actor_role,action,target_type,target_id,reason,before_state,after_state) VALUES (?,?,?,?,?,?,?::jsonb,?::jsonb)",actor,actor==null?"SYSTEM":"ADMIN",action,type,id,reason==null?null:reason.substring(0,Math.min(255,reason.length())),support.json(before),support.json(after));
    }
}
