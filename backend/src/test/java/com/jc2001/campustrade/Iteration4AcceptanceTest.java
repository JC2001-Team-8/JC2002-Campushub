package com.jc2001.campustrade;
import com.fasterxml.jackson.databind.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT) @TestPropertySource(properties= {
    "app.internal.token=test-internal-token","app.tasks.enabled=false"
}
) class Iteration4AcceptanceTest {
    @Autowired TestRestTemplate rest;
    @Autowired JdbcTemplate jdbc;
    private final ObjectMapper mapper=new ObjectMapper();
    static class Account {
        long id;
        String token;
        Account(long id,String token) {
            this.id=id;
            this.token=token;
        }
    }
    JsonNode request(HttpMethod method,String path,Object body,String token,String key,int expected)throws Exception {
        HttpHeaders h=new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        if(token!=null)h.setBearerAuth(token);
        if(key!=null)h.set("Idempotency-Key",key);
        ResponseEntity<String> r=rest.exchange("/api/v1"+path,method,new HttpEntity<>(body,h),String.class);
        assertEquals(expected,r.getStatusCodeValue(),method+" "+path+" "+r.getBody());
        return mapper.readTree(r.getBody());
    }
    JsonNode get(String p,Account a,int status)throws Exception {
        return request(HttpMethod.GET,p,null,a==null?null:a.token,null,status);
    }
    JsonNode post(String p,Object body,Account a,String key,int status)throws Exception {
        return request(HttpMethod.POST,p,body,a==null?null:a.token,key,status);
    }
    String key() {
        return UUID.randomUUID().toString();
    }
    Account user()throws Exception {
        String username="s4"+UUID.randomUUID().toString().replace("-","").substring(0,18);
        JsonNode r=post("/auth/register",Map.of("username",username,"email",username+"@example.com","password","Pass12345!","nickname","切片四用户"),null,null,201);
        JsonNode l=post("/auth/login",Map.of("username",username,"password","Pass12345!"),null,null,200);
        String token=l.path("data").path("accessToken").asText();
        long id=get("/auth/me",new Account(0,token),200).path("data").path("id").asLong();
        Account a=new Account(id,token);
        request(HttpMethod.PUT,"/users/me/trade-zones",Map.of("tradeZoneIds",List.of(1)),token,null,200);
        return a;
    }
    Account admin()throws Exception {
        Account a=user();
        jdbc.update("UPDATE users SET role='ADMIN' WHERE id=?",a.id);
        return a;
    }
    long item(Account seller,boolean swap)throws Exception {
        return post("/items",Map.of("title","切片四验收商品","categoryId",1,"conditionId",1,"estimatedPrice","20.00","tradeZoneId",1,"imageUrls",List.of("/static/uploads/slice4-test.jpg"),"swapPreference",swap?"ACCEPTING":"NOT_ACCEPTING"),seller,key(),201).path("data").path("id").asLong();
    }
    long order(Account seller,Account buyer,long... items)throws Exception {
        List<Long> carts=new ArrayList<>();
        for(long id:items)carts.add(post("/cart/items",Map.of("itemId",id),buyer,null,201).path("data").path("id").asLong());
        return post("/orders",Map.of("cartItemIds",carts,"tradeZoneId",1),buyer,key(),201).path("data").path("orders").get(0).path("id").asLong();
    }
    long completed(Account seller,Account buyer)throws Exception {
        long id=order(seller,buyer,item(seller,false));
        post("/orders/"+id+"/mock-pay",Map.of("confirm",true),buyer,key(),200);
        request(HttpMethod.PUT,"/orders/"+id+"/pickup-point",Map.of("pickupPointId",1),buyer.token,null,200);
        post("/orders/"+id+"/deliver",null,seller,null,200);
        post("/orders/"+id+"/confirm-receipt",null,buyer,key(),200);
        return id;
    }
    long swap(Account a,Account b,long offer,long target)throws Exception {
        long bundle=post("/swap-bundles",Map.of("title","验收交换包","itemIds",List.of(offer),"tradeZoneId",1),a,key(),201).path("data").path("id").asLong();
        return post("/swap-proposals",Map.of("proposerBundleId",bundle,"targetItemIds",List.of(target),"tradeZoneId",1),a,key(),201).path("data").path("id").asLong();
    }
    long ban(Account admin,Account target)throws Exception {
        return post("/admin/users/"+target.id+"/ban",Map.of("reason","验收处罚"),admin,key(),201).path("data").path("id").asLong();
    }
    JsonNode task(String task)throws Exception {
        HttpHeaders h=new HttpHeaders();
        h.set("X-Internal-Token","test-internal-token");
        ResponseEntity<String> r=rest.exchange("/api/v1/internal/tasks/"+task,HttpMethod.POST,new HttpEntity<>(null,h),String.class);
        assertEquals(200,r.getStatusCodeValue(),r.getBody());
        return mapper.readTree(r.getBody());
    }
    long count(String sql,Object...args) {
        return jdbc.queryForObject(sql,Long.class,args);
    }
    void expire(long id) {
        jdbc.update("UPDATE penalties SET started_at=now()-interval '80 hours',ends_at=now()-interval '8 hours' WHERE id=?",id);
    }
    @Test void allAdministratorRoutesRejectOrdinaryUsers()throws Exception {
        Account a=user();
        String[] gets= {
            "/admin/users","/admin/users/1","/admin/users/1/penalties","/admin/penalties","/admin/appeals","/admin/reports","/admin/audit-logs","/admin/dictionaries/CATEGORIES"
        }
        ;
        for(String path:gets)assertEquals("AUTH_ADMIN_REQUIRED",get(path,a,403).path("code").asText());
        String[] posts= {
            "/admin/users/1/ban","/admin/penalties/1/lift","/admin/items/1/takedown","/admin/items/1/restore","/admin/appeals/1/resolve","/admin/reports/1/handle"
        }
        ;
        for(String p:posts)post(p,Map.of(),a,key(),403);
        get("/admin/users",null,401);
        post("/internal/tasks/penalty-auto-unban",null,a,null,403);
    }
    @Test void banIs72HoursReplayAndPathBound()throws Exception {
        Account ad=admin(),a=user(),b=user();
        String key=key();
        JsonNode first=post("/admin/users/"+a.id+"/ban",Map.of("reason","违规","durationHours",1),ad,key,201).path("data");
        long id=first.path("id").asLong();
        assertEquals(72,count("SELECT extract(epoch FROM (ends_at-started_at))::bigint/3600 FROM penalties WHERE id=?",id));
        assertEquals("RESTRICTED",jdbc.queryForObject("SELECT status::text FROM users WHERE id=?",String.class,a.id));
        assertEquals(id,post("/admin/users/"+a.id+"/ban",Map.of("reason","违规","durationHours",1),ad,key,201).path("data").path("id").asLong());
        post("/admin/users/"+a.id+"/ban",Map.of("reason","重复处罚"),ad,key(),409);
        post("/admin/users/"+b.id+"/ban",Map.of("reason","违规","durationHours",1),ad,key,409);
        assertEquals(1,count("SELECT count(*) FROM notifications WHERE recipient_id=? AND type='PENALTY_BANNED' AND ref_id=?",a.id,id));
        post("/admin/users/"+ad.id+"/ban",Map.of("reason","不应允许"),ad,key(),403);
        assertEquals("VALIDATION_REASON_REQUIRED",post("/admin/users/"+b.id+"/ban",Map.of("reason","  "),ad,key(),400).path("code").asText());
    }
    @Test void twoConcurrentBansCreateOnePenalty()throws Exception {
        Account ad=admin(),a=user();
        ExecutorService pool=Executors.newFixedThreadPool(2);
        try {
            List<Future<Integer>> fs=new ArrayList<>();
            for(int i=0;i<2;i++)fs.add(pool.submit(()-> {
                HttpHeaders h=new HttpHeaders();h.setBearerAuth(ad.token);h.set("Idempotency-Key",key());return rest.postForEntity("/api/v1/admin/users/"+a.id+"/ban",new HttpEntity<>(Map.of("reason","并发处罚"),h),String.class).getStatusCodeValue();
            }
            ));
            List<Integer> results=List.of(fs.get(0).get(30,TimeUnit.SECONDS),fs.get(1).get(30,TimeUnit.SECONDS));
            assertTrue(results.contains(201));
            assertTrue(results.contains(409));
            assertEquals(1,count("SELECT count(*) FROM penalties WHERE target_user_id=? AND penalty_type='BAN_3D'",a.id));
        }
        finally {
            pool.shutdownNow();
        }
    }
    @Test void approvedAppealPreservesHistoryAndAuditsLongNote()throws Exception {
        Account ad=admin(),a=user(),other=user();
        long pid=ban(ad,a);
        post("/penalties/"+pid+"/appeals",Map.of("reason","越权"),other,key(),403);
        String k=key();
        long aid=post("/penalties/"+pid+"/appeals",Map.of("reason","请求复核"),a,k,201).path("data").path("id").asLong();
        assertEquals(aid,post("/penalties/"+pid+"/appeals",Map.of("reason","请求复核"),a,k,201).path("data").path("id").asLong());
        post("/penalties/"+pid+"/appeals",Map.of("reason","再次申请"),a,key(),409);
        String note="复".repeat(1000),resolve=key();
        post("/admin/appeals/"+aid+"/resolve",Map.of("decision","APPROVED","note",note),ad,resolve,200);
        post("/admin/appeals/"+aid+"/resolve",Map.of("decision","APPROVED","note",note),ad,resolve,200);
        post("/admin/appeals/"+aid+"/resolve",Map.of("decision","REJECTED","note","重复处理"),ad,key(),409);
        assertEquals("ACTIVE",jdbc.queryForObject("SELECT status::text FROM users WHERE id=?",String.class,a.id));
        assertEquals("APPEAL_APPROVED",jdbc.queryForObject("SELECT lift_source::text FROM penalties WHERE id=?",String.class,pid));
        assertEquals(1000,count("SELECT length(resolution_note) FROM appeals WHERE id=?",aid));
        assertEquals(1,count("SELECT count(*) FROM audit_logs WHERE target_type='APPEAL' AND target_id=? AND action='APPEAL_RESOLVE'",aid));
        get("/users/me/penalties",a,200);
        get("/appeals/mine",a,200);
    }
    @Test void rejectedAppealKeepsRestrictionAndExpiryClosesPendingAppeal()throws Exception {
        Account ad=admin(),a=user();
        long pid=ban(ad,a);
        long aid=post("/penalties/"+pid+"/appeals",Map.of("reason","复核"),a,key(),201).path("data").path("id").asLong();
        post("/admin/appeals/"+aid+"/resolve",Map.of("decision","REJECTED","note","证据充分"),ad,key(),200);
        assertEquals("RESTRICTED",jdbc.queryForObject("SELECT status::text FROM users WHERE id=?",String.class,a.id));
        expire(pid);
        task("penalty-auto-unban");
        assertEquals("EXPIRED",jdbc.queryForObject("SELECT status::text FROM penalties WHERE id=?",String.class,pid));
        Account b=user();
        long p2=ban(ad,b);
        long a2=post("/penalties/"+p2+"/appeals",Map.of("reason","等待处理"),b,key(),201).path("data").path("id").asLong();
        expire(p2);
        task("penalty-auto-unban");
        task("penalty-auto-unban");
        assertEquals("REJECTED",jdbc.queryForObject("SELECT status::text FROM appeals WHERE id=?",String.class,a2));
        assertEquals(1,count("SELECT count(*) FROM notifications WHERE type='PENALTY_EXPIRED' AND ref_id=?",p2));
    }
    @Test void manualUnbanAndExpiryRaceHasOneTerminalTransition()throws Exception {
        Account ad=admin(),a=user();
        long pid=ban(ad,a);
        expire(pid);
        ExecutorService pool=Executors.newFixedThreadPool(2);
        try {
            Future<?> f=pool.submit(()-> {
                HttpHeaders h=new HttpHeaders();h.setBearerAuth(ad.token);h.set("Idempotency-Key",key());int code=rest.postForEntity("/api/v1/admin/penalties/"+pid+"/lift",new HttpEntity<>(Map.of("reason","人工复核"),h),String.class).getStatusCodeValue();assertTrue(code==200||code==409);
            }
            );
            Future<?> g=pool.submit(()-> {
                try {
                    task("penalty-auto-unban");
                }
                catch(Exception e) {
                    throw new RuntimeException(e);
                }
            }
            );
            f.get(30,TimeUnit.SECONDS);
            g.get(30,TimeUnit.SECONDS);
            assertEquals(1,count("SELECT count(*) FROM audit_logs WHERE target_type='PENALTY' AND target_id=? AND action IN ('USER_UNBAN','PENALTY_EXPIRE')",pid));
            assertEquals(1,count("SELECT count(*) FROM notifications WHERE ref_type='PENALTY' AND ref_id=? AND type IN ('PENALTY_LIFTED','PENALTY_EXPIRED')",pid));
        }
        finally {
            pool.shutdownNow();
        }
    }
    @Test void takedownCancelsPaidMultiItemOrderAndReleasesEveryOccupation()throws Exception {
        Account ad=admin(),seller=user(),buyer=user();
        long i=item(seller,false),j=item(seller,false),o=order(seller,buyer,i,j);
        post("/orders/"+o+"/mock-pay",Map.of("confirm",true),buyer,key(),200);
        String k=key();
        JsonNode result=post("/admin/items/"+i+"/takedown",Map.of("reason","违规商品"),ad,k,200).path("data");
        assertEquals(1,result.path("affectedOrders").asInt());
        post("/admin/items/"+i+"/takedown",Map.of("reason","违规商品"),ad,k,200);
        assertEquals("BANNED",jdbc.queryForObject("SELECT status::text FROM items WHERE id=?",String.class,i));
        assertEquals("IN_SALE",jdbc.queryForObject("SELECT status::text FROM items WHERE id=?",String.class,j));
        assertEquals(0,count("SELECT count(*) FROM item_occupations WHERE ref_type='ORDER' AND ref_id=? AND released_at IS NULL",o));
        assertEquals("ADMIN_TAKEDOWN",jdbc.queryForObject("SELECT cancel_reason::text FROM orders WHERE id=?",String.class,o));
        assertEquals(2,count("SELECT count(*) FROM notifications WHERE type='ORDER_ADMIN_CANCELLED' AND ref_id=?",o));
        assertEquals("PAID",jdbc.queryForObject("SELECT before_state->>'status' FROM audit_logs WHERE target_type='ORDER' AND target_id=? AND action='ORDER_ADMIN_CANCEL'",String.class,o));
        post("/admin/items/"+i+"/restore",Map.of("reason","复核误判","restoreTo","OFF_SHELF"),ad,key(),200);
        assertEquals("OFF_SHELF",jdbc.queryForObject("SELECT status::text FROM items WHERE id=?",String.class,i));
    }
    @Test void acceptedSwapTakedownVoidsWholeProposalAndRetainsCodeHistory()throws Exception {
        Account ad=admin(),a=user(),b=user();
        long i=item(a,true),j=item(b,true),p=swap(a,b,i,j);
        post("/swap-proposals/"+p+"/accept",null,b,key(),200);
        JsonNode r=post("/admin/items/"+j+"/takedown",Map.of("reason","违规交换商品"),ad,key(),200).path("data");
        assertEquals(1,r.path("voidedSwapProposals").asInt());
        assertEquals("VOID_ITEM_BANNED",jdbc.queryForObject("SELECT termination_reason::text FROM swap_proposals WHERE id=?",String.class,p));
        assertEquals("IN_SALE",jdbc.queryForObject("SELECT status::text FROM items WHERE id=?",String.class,i));
        assertEquals("BANNED",jdbc.queryForObject("SELECT status::text FROM items WHERE id=?",String.class,j));
        assertEquals(0,count("SELECT count(*) FROM item_occupations WHERE ref_type='SWAP' AND ref_id=? AND released_at IS NULL",p));
        assertEquals("EXPIRED",jdbc.queryForObject("SELECT status::text FROM swap_codes WHERE swap_proposal_id=?",String.class,p));
        assertEquals(2,count("SELECT count(*) FROM notifications WHERE type='SWAP_VOIDED' AND ref_id=?",p));
        assertEquals("ACCEPTED",jdbc.queryForObject("SELECT before_state->>'status' FROM audit_logs WHERE target_type='SWAP_PROPOSAL' AND target_id=? AND action='SWAP_VOID'",String.class,p));
    }
    @Test void restorationRejectsAnActiveOccupationAndRollsBack()throws Exception {
        Account ad=admin(),seller=user(),buyer=user();
        long i=item(seller,false);
        post("/admin/items/"+i+"/takedown",Map.of("reason","违规"),ad,key(),200);
        long other=item(seller,false),o=order(seller,buyer,other);
        jdbc.update("INSERT INTO item_occupations(item_id,ref_type,ref_id) VALUES (?,'ORDER',?)",i,o);
        post("/admin/items/"+i+"/restore",Map.of("reason","错误恢复"),ad,key(),409);
        assertEquals("BANNED",jdbc.queryForObject("SELECT status::text FROM items WHERE id=?",String.class,i));
    }
    @Test void reportsDeduplicateHideReporterAndRemainAvailableWhileRestricted()throws Exception {
        Account ad=admin(),seller=user(),reporter=user(),stranger=user();
        long i=item(seller,false);
        ban(ad,reporter);
        long id=post("/items/"+i+"/reports",Map.of("reason","FAKE_INFO"),reporter,null,201).path("data").path("id").asLong();
        JsonNode duplicate=post("/items/"+i+"/reports",Map.of("reason","OTHER"),reporter,null,200);
        assertEquals(id,duplicate.path("data").path("id").asLong());
        assertEquals("REPORT_ALREADY_EXISTS",duplicate.path("code").asText());
        get("/reports/"+id,stranger,403);
        get("/reports/"+id,seller,403);
        get("/reports/"+id,ad,200);
        post("/items/"+i+"/reports",Map.of("reason","OTHER"),seller,null,422);
        String k=key();
        post("/admin/reports/"+id+"/handle",Map.of("status","HANDLED","note","已核实"),ad,k,200);
        post("/admin/reports/"+id+"/handle",Map.of("status","HANDLED","note","已核实"),ad,k,200);
        post("/admin/reports/"+id+"/handle",Map.of("status","DISMISSED","note","重复"),ad,key(),409);
        post("/items/"+i+"/reports",Map.of("reason","OTHER"),reporter,null,201);
        get("/users/me/reports",reporter,200);
    }
    @Test void reviewVisibilityCannotBeBypassedThroughReceivedReviews()throws Exception {
        Account seller=user(),buyer=user(),third=user();
        long o=completed(seller,buyer);
        post("/orders/"+o+"/reviews",Map.of("rating",5,"content","交易顺利"),buyer,key(),201);
        JsonNode hidden=get("/orders/"+o+"/reviews",seller,200).path("data");
        assertTrue(hidden.path("counterpartyReview").isMissingNode()||hidden.path("counterpartyReview").isNull());
        assertEquals(0,get("/users/me/reviews",seller,200).path("data").path("totalElements").asLong());
        post("/orders/"+o+"/reviews",Map.of("rating",5),buyer,key(),409);
        post("/orders/"+o+"/reviews",Map.of("rating",4),third,key(),403);
        post("/orders/"+o+"/reviews",Map.of("rating",6),seller,key(),400);
        post("/orders/"+o+"/reviews",Map.of("rating",4),seller,key(),201);
        assertEquals("BOTH_REVIEWED",get("/orders/"+o+"/reviews",seller,200).path("data").path("reviewStatus").asText());
        assertEquals(1,get("/users/me/reviews",seller,200).path("data").path("totalElements").asLong());
        jdbc.update("UPDATE orders SET review_deadline=now()-interval '1 minute' WHERE id=?",o);
        task("review-window-close");
        assertEquals("BOTH_REVIEWED",jdbc.queryForObject("SELECT review_status::text FROM orders WHERE id=?",String.class,o));
    }
    @Test void windowClosureIsIdempotentAndNeverChangesTransactionStatus()throws Exception {
        Account seller=user(),buyer=user();
        long o=completed(seller,buyer);
        jdbc.update("UPDATE orders SET review_deadline=now()-interval '1 minute' WHERE id=?",o);
        post("/orders/"+o+"/reviews",Map.of("rating",5),buyer,key(),409);
        task("review-window-close");
        task("review-window-close");
        assertEquals("WINDOW_CLOSED",jdbc.queryForObject("SELECT review_status::text FROM orders WHERE id=?",String.class,o));
        assertEquals("COMPLETED",jdbc.queryForObject("SELECT status::text FROM orders WHERE id=?",String.class,o));
        assertEquals(0,count("SELECT count(*) FROM reviews WHERE order_id=?",o));
        assertEquals(2,count("SELECT count(*) FROM notifications WHERE ref_type='ORDER' AND ref_id=? AND type='REVIEW_WINDOW_CLOSED'",o));
    }
    @Test void notificationPreferencesForceGovernanceAndReadScopeIsPrivate()throws Exception {
        Account ad=admin(),a=user(),b=user();
        request(HttpMethod.PUT,"/users/me/notification-settings",Map.of("inAppEnabled",false),a.token,null,200);
        long pid=ban(ad,a);
        assertEquals(1,count("SELECT count(*) FROM notifications WHERE recipient_id=? AND ref_id=? AND type='PENALTY_BANNED'",a.id,pid));
        long notification=jdbc.queryForObject("SELECT id FROM notifications WHERE recipient_id=? AND ref_id=? AND type='PENALTY_BANNED'",Long.class,a.id,pid);
        post("/notifications/read",Map.of("ids",List.of(notification)),b,null,200);
        assertEquals(0,count("SELECT count(*) FROM notifications WHERE id=? AND is_read",notification));
        post("/notifications/read",Map.of(),a,null,200);
        post("/notifications/read",Map.of(),a,null,200);
        assertEquals(1,count("SELECT count(*) FROM notifications WHERE id=? AND is_read AND read_at IS NOT NULL",notification));
        get("/notifications?sort=password_hash,desc",a,400);
        get("/notifications?type=PENALTY_BANNED&unreadOnly=false&sort=created_at,desc",a,200);
        get("/notifications/unread-count",a,200);
    }
    @Test void administratorQueriesPaginateFilterAndIncludeInactiveDictionaries()throws Exception {
        Account ad=admin(),a=user();
        long pid=ban(ad,a);
        get("/admin/users?userId="+a.id,ad,200);
        get("/admin/users/"+a.id,ad,200);
        get("/admin/users/"+a.id+"/penalties",ad,200);
        get("/admin/penalties?targetUserId="+a.id+"&status=ACTIVE",ad,200);
        get("/admin/appeals?status=SUBMITTED",ad,200);
        get("/admin/reports?status=PENDING",ad,200);
        get("/admin/audit-logs?targetType=USER&targetId="+a.id,ad,200);
        for(String type:List.of("CATEGORIES","ITEM_CONDITIONS","TRADE_ZONES","PICKUP_POINTS"))get("/admin/dictionaries/"+type,ad,200);
        get("/admin/users?page=-1",ad,400);
        get("/admin/users?size=101",ad,400);
        get("/admin/users/999999999",ad,404);
        post("/admin/penalties/"+pid+"/lift",Map.of("reason","验收完成"),ad,key(),200);
    }
    @Test void restrictedUsersCanFinishExistingOrdersButCannotReview()throws Exception {
        Account ad=admin(),seller=user(),buyer=user();
        long o=order(seller,buyer,item(seller,false));
        post("/orders/"+o+"/mock-pay",Map.of("confirm",true),buyer,key(),200);
        request(HttpMethod.PUT,"/orders/"+o+"/pickup-point",Map.of("pickupPointId",1),buyer.token,null,200);
        ban(ad,seller);
        ban(ad,buyer);
        post("/orders/"+o+"/deliver",null,seller,null,200);
        post("/orders/"+o+"/confirm-receipt",null,buyer,key(),200);
        JsonNode denied=post("/orders/"+o+"/reviews",Map.of("rating",5),buyer,key(),403);
        assertEquals("USER_RESTRICTED_CANNOT_WRITE",denied.path("code").asText());
        assertTrue(denied.path("details").has("restrictedUntil"));
        get("/notifications",buyer,200);
        get("/users/me/penalties",buyer,200);
        get("/orders/"+o,buyer,200);
    }
    @Test void swapReviewWindowClosureRetainsCompletedStatusAndCreatesNoRating()throws Exception {
        Account a=user(),b=user();
        long p=swap(a,b,item(a,true),item(b,true));
        post("/swap-proposals/"+p+"/accept",null,b,key(),200);
        String code=get("/swap-proposals/"+p+"/swap-code",a,200).path("data").path("code").asText();
        post("/swap-proposals/"+p+"/swap-code/verify",Map.of("code",code),a,null,200);
        post("/swap-proposals/"+p+"/confirm",Map.of("confirm",true),a,key(),200);
        post("/swap-proposals/"+p+"/confirm",Map.of("confirm",true),b,key(),200);
        jdbc.update("UPDATE swap_proposals SET completed_at=now()-interval '8 days' WHERE id=?",p);
        task("review-window-close");
        task("review-window-close");
        assertEquals("COMPLETED",jdbc.queryForObject("SELECT status::text FROM swap_proposals WHERE id=?",String.class,p));
        assertEquals(0,count("SELECT count(*) FROM reviews WHERE swap_proposal_id=?",p));
        assertEquals(1,count("SELECT count(*) FROM audit_logs WHERE action='SWAP_REVIEW_WINDOW_CLOSE' AND target_id=?",p));
        assertEquals(2,count("SELECT count(*) FROM notifications WHERE ref_type='SWAP' AND type='REVIEW_WINDOW_CLOSED' AND ref_id=?",p));
        post("/swap-proposals/"+p+"/reviews",Map.of("rating",5),a,key(),409);
    }
    @Autowired org.springframework.transaction.PlatformTransactionManager transactions;
    @Autowired com.jc2001.campustrade.service.governance.DomainEvents events;
    @Test void rolledBackBusinessEventIsNotDeliveredAndCommittedReplayDeduplicates()throws Exception {
        Account a=user();
        long item=item(a,false);
        org.springframework.transaction.support.TransactionTemplate tx=new org.springframework.transaction.support.TransactionTemplate(transactions);
        assertThrows(IllegalStateException.class,()->tx.execute(status-> {
            events.send("ITEM_BANNED","ITEM",item,null,"rollback-test","回滚通知",a.id);throw new IllegalStateException("rollback");
        }
        ));
        assertEquals(0,count("SELECT count(*) FROM notifications WHERE recipient_id=? AND ref_type='ITEM' AND ref_id=?",a.id,item));
        tx.execute(status-> {
            events.send("ITEM_BANNED","ITEM",item,null,"commit-test","提交通知",a.id);events.send("ITEM_BANNED","ITEM",item,null,"commit-test","提交通知",a.id);return null;
        }
        );
        assertEquals(1,count("SELECT count(*) FROM notifications WHERE recipient_id=? AND ref_type='ITEM' AND ref_id=?",a.id,item));
    }

    @Test
    void reverseCartOrderDoesNotDeadlockOrPartiallyReserve() throws Exception {
        Account seller=user(),a=user(),b=user();
        long first=item(seller,false),second=item(seller,false);
        List<Long> aCart=new ArrayList<>(),bCart=new ArrayList<>();
        for(long id:new long[]{first,second})aCart.add(post("/cart/items",Map.of("itemId",id),a,null,201).path("data").path("id").asLong());
        for(long id:new long[]{second,first})bCart.add(post("/cart/items",Map.of("itemId",id),b,null,201).path("data").path("id").asLong());
        ExecutorService pool=Executors.newFixedThreadPool(2);
        CountDownLatch ready=new CountDownLatch(2),go=new CountDownLatch(1);
        try {
            List<Future<Integer>> futures=new ArrayList<>();
            for(int i=0;i<2;i++){
                final Account buyer=i==0?a:b;
                final List<Long> cart=i==0?aCart:bCart;
                futures.add(pool.submit(()->{
                    HttpHeaders headers=new HttpHeaders();headers.setBearerAuth(buyer.token);headers.set("Idempotency-Key",key());
                    ready.countDown();assertTrue(go.await(10,TimeUnit.SECONDS));
                    return rest.postForEntity("/api/v1/orders",new HttpEntity<>(Map.of("cartItemIds",cart,"tradeZoneId",1),headers),String.class).getStatusCodeValue();
                }));
            }
            assertTrue(ready.await(10,TimeUnit.SECONDS));go.countDown();
            List<Integer> statuses=List.of(futures.get(0).get(30,TimeUnit.SECONDS),futures.get(1).get(30,TimeUnit.SECONDS));
            assertEquals(1,statuses.stream().filter(status->status==201).count());
            assertEquals(1,statuses.stream().filter(status->status==409).count());
            assertEquals(2,count("SELECT count(*) FROM item_occupations WHERE item_id IN (?,?) AND released_at IS NULL",first,second));
            assertEquals(1,count("SELECT count(DISTINCT ref_id) FROM item_occupations WHERE item_id IN (?,?) AND released_at IS NULL",first,second));
        } finally {go.countDown();pool.shutdownNow();}
    }
}
