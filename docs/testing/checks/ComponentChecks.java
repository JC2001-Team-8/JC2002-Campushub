package com.jc2001.campustrade.security;
import java.util.*;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import com.jc2001.campustrade.dto.response.DecimalString;
import com.jc2001.campustrade.service.impl.AuthServiceImpl;
public class ComponentChecks {
 static int errors=0;
 static void test(String id, boolean ok){
   System.out.println(id+" "+(ok?"PASS":"FAIL")); if(!ok)errors++;
 }
 public static void main(String[] args){
   String key=UUID.randomUUID().toString();
   JwtTokenProvider jwt=new JwtTokenProvider(key,3600,"campus-test");
   jwt.init();
   String token=jwt.generateToken(10L,"testuser","USER","ACTIVE");
   test("C01_identity",jwt.validateToken(token)&&jwt.getUserId(token)==10L&&"testuser".equals(jwt.getUsername(token))&&"USER".equals(jwt.getRole(token)));
   test("C02_bearer",token.equals(jwt.resolveToken("Bearer "+token)));
   test("C03_empty_header",jwt.resolveToken("Bearer ")==null&&jwt.resolveToken(null)==null);
   JwtTokenProvider past=new JwtTokenProvider(key,-60,"campus-test");
   past.init();
   String expired=past.generateToken(10L,"testuser","USER","ACTIVE");
   test("C04_expiry",!jwt.validateToken(expired)&&jwt.isExpired(expired));
   AuthenticatedUser u=new AuthenticatedUser(1L,"u","","RESTRICTED",null,List.of(new SimpleGrantedAuthority("ROLE_USER")));
   test("C05_restricted_login",u.isEnabled()&&u.isRestricted()&&!u.isAdmin());
   test("C06_admin",new AuthenticatedUser(2L,"a","","ACTIVE",null,List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))).isAdmin());
   test("C07_price",new DecimalString("30.1").getValue().equals("30.10"));
   test("C08_zero_price",new DecimalString("0").getValue().equals("0.00"));
   boolean precision=false;
   try{new DecimalString("1.005");}catch(ArithmeticException expected){precision=true;}
   test("C09_precision",precision);
   new AuthServiceImpl(null,null,jwt).logout();
   test("C10_FR104_logout_invalidates_token",!jwt.validateToken(token));
   if(errors>0)System.exit(1);
 }
}
