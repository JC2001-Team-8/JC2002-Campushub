package com.jc2001.campustrade.service.governance;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.jc2001.campustrade.common.*;
import com.jc2001.campustrade.common.PageResult;
import com.jc2001.campustrade.dto.response.*;
import com.jc2001.campustrade.security.AuthenticatedUser;
import java.beans.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
/** Authentication, projection and pagination shared by the governance slice. */
@Component public class Slice4Support {
    public final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final com.jc2001.campustrade.security.TradingAccess tradingAccess;
    public Slice4Support(JdbcTemplate jdbc,ObjectMapper mapper,com.jc2001.campustrade.security.TradingAccess tradingAccess) {
        this.tradingAccess=tradingAccess;
        this.jdbc=jdbc;
        this.mapper=mapper;
    }
    public Long uid() {
        Object p=SecurityContextHolder.getContext().getAuthentication()==null?null:SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        if(!(p instanceof AuthenticatedUser))throw new DomainException(ErrorCode.UNAUTHORIZED);
        return ((AuthenticatedUser)p).getUserId();
    }
    public boolean admin() {
        return SecurityContextHolder.getContext().getAuthentication()!=null && SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream().anyMatch(a->"ROLE_ADMIN".equals(a.getAuthority()));
    }
    public Long requireAdmin() {
        Long u=uid();
        if(!admin())throw new DomainException(ErrorCode.AUTH_ADMIN_REQUIRED);
        return u;
    }
    public void trading() {
        tradingAccess.requireWritable(uid());
    }
    public Map<String,Object> row(String table,Long id,ErrorCode error,boolean lock) {
        // Table names originate only from repository constants and internal call sites.
        List<Map<String,Object>> rows=jdbc.queryForList("SELECT * FROM "+table+" WHERE id=?"+(lock?" FOR UPDATE":""),id);
        if(rows.isEmpty())throw new DomainException(error);
        return rows.get(0);
    }
    public static Long number(Map<String,Object> r,String k) {
        return r.get(k)==null?null:((Number)r.get(k)).longValue();
    }
    public static String text(Map<String,Object> r,String k) {
        return r.get(k)==null?null:r.get(k).toString();
    }
    public static Instant instant(Object v) {
        if(v==null)return null;
        if(v instanceof Timestamp)return ((Timestamp)v).toInstant();
        if(v instanceof Instant)return (Instant)v;
        return Instant.parse(v.toString());
    }
    public static String reason(String s,int max) {
        if(s==null||s.trim().isEmpty())throw new DomainException(ErrorCode.VALIDATION_REASON_REQUIRED);
        if(s.length()>max)throw new DomainException(ErrorCode.VALIDATION_ERROR);
        return s.trim();
    }
    public static void length(String s,int max) {
        if(s!=null&&s.length()>max)throw new DomainException(ErrorCode.VALIDATION_ERROR);
    }
    public static void page(Integer p,Integer s) {
        if(p==null||s==null||p<0||s<1||s>100)throw new DomainException(ErrorCode.VALIDATION_ERROR);
    }
    public <T> T dto(Map<String,Object> row,Class<T> type) {
        try {
            Set<String> names=new HashSet<>();
            for(PropertyDescriptor d:Introspector.getBeanInfo(type).getPropertyDescriptors())if(d.getWriteMethod()!=null)names.add(d.getName());
            Map<String,Object> values=new LinkedHashMap<>();
            for(Map.Entry<String,Object> e:row.entrySet()) {
                String[] parts=e.getKey().split("_");
                StringBuilder key=new StringBuilder(parts[0]);
                for(int i=1;i<parts.length;i++)key.append(Character.toUpperCase(parts[i].charAt(0))).append(parts[i].substring(1));
                if(names.contains(key.toString())) {
                    Object v=e.getValue();
                    if(v instanceof Timestamp)v=((Timestamp)v).toInstant();
                    else if(v!=null&&v.getClass().getName().equals("org.postgresql.util.PGobject"))v=v.toString();
                    values.put(key.toString(),v);
                }
            }
            return mapper.convertValue(values,type);
        }
        catch(IntrospectionException ex) {
            throw new IllegalStateException(ex);
        }
    }
    public UserProfile profile(Long id) {
        return dto(row("users",id,ErrorCode.USER_NOT_FOUND,false),UserProfile.class);
    }
    public AdminUserSummary user(Long id) {
        Map<String,Object> r=row("users",id,ErrorCode.USER_NOT_FOUND,false);
        AdminUserSummary u=dto(r,AdminUserSummary.class);
        u.setRegisteredAt(instant(r.get("created_at")));
        u.setItemsInSaleCount(jdbc.queryForObject("SELECT count(*) FROM items WHERE seller_id=? AND status='IN_SALE' AND deleted_at IS NULL",Long.class,id));
        u.setPenaltyCount(jdbc.queryForObject("SELECT count(*) FROM penalties WHERE target_user_id=?",Long.class,id));
        List<Long> p=jdbc.queryForList("SELECT id FROM penalties WHERE target_user_id=? AND status IN ('ACTIVE','APPEALING') AND penalty_type='BAN_3D' ORDER BY id LIMIT 1",Long.class,id);
        u.setActivePenaltyId(p.isEmpty()?null:p.get(0));
        return u;
    }
    public <T> PageResult<T> paginate(String select,String where,List<Object> args,int page,int size,java.util.function.Function<Map<String,Object>,T> map) {
        page(page,size);
        Long n=jdbc.queryForObject("SELECT count(*) FROM ("+select+where+") q",Long.class,args.toArray());
        List<Object> a=new ArrayList<>(args);
        a.add(size);
        a.add((long)page*size);
        List<T> out=new ArrayList<>();
        for(Map<String,Object> row:jdbc.queryForList(select+where+" ORDER BY id DESC LIMIT ? OFFSET ?",a.toArray()))out.add(map.apply(row));
        return PageResult.of(page,size,n,out);
    }
    public String json(Object v) {
        try {
            return mapper.writeValueAsString(v);
        }
        catch(Exception e) {
            throw new IllegalStateException(e);
        }
    }
    @SuppressWarnings("unchecked") public Map<String,Object> object(Object v) {
        if(v==null)return null;
        try {
            return mapper.readValue(v.toString(),Map.class);
        }
        catch(Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
