package com.jc2001.campustrade.security;
import com.jc2001.campustrade.common.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
@Component public class TradingAccess {
    private final JdbcTemplate jdbc;
    public TradingAccess(JdbcTemplate jdbc) {
        this.jdbc=jdbc;
    }
    public void requireWritable(Long uid) {
        Map<String,Object> u=user(uid);
        if("ADMIN".equals(String.valueOf(u.get("role"))))throw new DomainException(ErrorCode.AUTH_FORBIDDEN_TRADING_AS_ADMIN);
        if("RESTRICTED".equals(String.valueOf(u.get("status"))))deny(uid,u);
    }
    public void requireOrderSettlement(Long uid,Long orderId) {
        Map<String,Object>u=user(uid);
        if("ADMIN".equals(String.valueOf(u.get("role"))))throw new DomainException(ErrorCode.AUTH_FORBIDDEN_TRADING_AS_ADMIN);
        if(!"RESTRICTED".equals(String.valueOf(u.get("status"))))return;
        Long n=jdbc.queryForObject("SELECT count(*) FROM orders o JOIN penalties p ON p.target_user_id=? AND p.penalty_type='BAN_3D' AND p.status IN ('ACTIVE','APPEALING') WHERE o.id=? AND o.created_at<p.started_at",Long.class,uid,orderId);
        if(n==null||n==0)deny(uid,u);
    }
    private Map<String,Object> user(Long uid) {
        List<Map<String,Object>>rs=jdbc.queryForList("SELECT role,status,restricted_until FROM users WHERE id=?",uid);
        if(rs.isEmpty())throw new DomainException(ErrorCode.USER_NOT_FOUND);
        return rs.get(0);
    }
    private void deny(Long uid,Map<String,Object> u) {
        Map<String,Object>d=new LinkedHashMap<>();
        Object time=u.get("restricted_until");
        if(time instanceof java.sql.Timestamp)time=((java.sql.Timestamp)time).toInstant();
        d.put("restrictedUntil",time);
        List<Long>p=jdbc.queryForList("SELECT id FROM penalties WHERE target_user_id=? AND penalty_type='BAN_3D' AND status IN ('ACTIVE','APPEALING') ORDER BY id DESC LIMIT 1",Long.class,uid);
        if(!p.isEmpty())d.put("penaltyId",p.get(0));
        throw new DomainException(ErrorCode.USER_RESTRICTED_CANNOT_WRITE,ErrorCode.USER_RESTRICTED_CANNOT_WRITE.getDefaultMessage(),d);
    }
}
