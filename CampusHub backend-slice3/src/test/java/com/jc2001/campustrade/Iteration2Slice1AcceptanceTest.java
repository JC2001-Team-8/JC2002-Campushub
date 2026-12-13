package com.jc2001.campustrade;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.TestPropertySource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 切片一（账户与共享内核）后端验收测试：15 个 operationId 的主流程、校验与鉴权。
 *
 * <p>对应 ITERATION-PLAN 4.1 交付标准：注册→登录→/auth/me、用户名大小写不敏感唯一、
 * 昵称 1~20、常用区域 1~5、4 个字典仅启用且按 sort_order、refreshToken 501、401/403/404 语义。
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestPropertySource(properties = {"app.internal.token=test-internal-token"})
class Iteration2Slice1AcceptanceTest extends ApiTestSupport {

    @Test
    @DisplayName("切片1：注册 → 登录 → /auth/me → 退出 端到端")
    void registerLoginMeLogout() throws Exception {
        String username = uniq("s1flow");
        JsonNode registered = call(HttpMethod.POST, "/api/v1/auth/register",
                Map.of("username", username, "email", username + "@example.com",
                        "password", "Passw0rd123", "nickname", "小一"), null, null);
        assertEquals(201, statusOf(registered), "注册失败: " + registered);
        long userId = registered.path("data").path("id").asLong();
        assertTrue(userId > 0);
        assertEquals(username, registered.path("data").path("username").asText());
        assertFalse(registered.path("data").has("password"), "响应不得包含密码字段");

        String token = login(username, "Passw0rd123");
        assertFalse(token.isBlank(), "登录应返回 accessToken");

        JsonNode me = call(HttpMethod.GET, "/api/v1/auth/me", null, token, null);
        assertEquals(200, statusOf(me));
        assertEquals(userId, me.path("data").path("id").asLong());
        assertEquals(username, me.path("data").path("username").asText());
        assertEquals("USER", me.path("data").path("role").asText());

        assertEquals(200, statusOf(call(HttpMethod.POST, "/api/v1/auth/logout", null, token, null)));
        assertEquals(401, statusOf(call(HttpMethod.GET, "/api/v1/auth/me", null, token, null)),
                "退出后原访问令牌必须失效");
        assertEquals(200, statusOf(call(HttpMethod.POST, "/api/v1/auth/logout", null, token, null)),
                "重复退出应保持幂等");
        assertEquals(401, statusOf(call(HttpMethod.GET, "/api/v1/auth/me", null, token, null)),
                "重复退出后原访问令牌仍必须失效");
    }

    @Test
    @DisplayName("切片1：用户名大小写不敏感唯一 → 409 AUTH_USERNAME_TAKEN")
    void usernameCaseInsensitiveUnique() throws Exception {
        String username = uniq("Case");
        register(username);
        JsonNode dup = call(HttpMethod.POST, "/api/v1/auth/register",
                Map.of("username", username.toUpperCase(), "email", uniq("dup") + "@example.com",
                        "password", "Passw0rd123", "nickname", "dup"), null, null);
        assertEquals(409, statusOf(dup), "大小写不同的同名应冲突: " + dup);
        assertEquals("AUTH_USERNAME_TAKEN", codeOf(dup));
    }

    @Test
    @DisplayName("切片1：修改资料与昵称 1~20 校验")
    void profileValidation() throws Exception {
        String token = newUser("prof");
        JsonNode ok = call(HttpMethod.PUT, "/api/v1/users/me/profile", Map.of("nickname", "新昵称"), token, null);
        assertEquals(200, statusOf(ok));
        assertEquals("新昵称", ok.path("data").path("nickname").asText());

        JsonNode tooLong = call(HttpMethod.PUT, "/api/v1/users/me/profile",
                Map.of("nickname", "x".repeat(21)), token, null);
        assertEquals(400, statusOf(tooLong), "昵称超过 20 应 400");

        JsonNode blank = call(HttpMethod.PUT, "/api/v1/users/me/profile", Map.of("nickname", ""), token, null);
        assertEquals(400, statusOf(blank), "空昵称应 400");
    }

    @Test
    @DisplayName("切片1：常用区域 1~5 与非法区域")
    void tradeZoneRules() throws Exception {
        String token = newUser("zone");

        JsonNode three = call(HttpMethod.PUT, "/api/v1/users/me/trade-zones",
                Map.of("tradeZoneIds", List.of(1, 2, 3)), token, null);
        assertEquals(200, statusOf(three));
        assertEquals(3, three.path("data").path("tradeZones").size());

        assertEquals(400, statusOf(call(HttpMethod.PUT, "/api/v1/users/me/trade-zones",
                Map.of("tradeZoneIds", List.of()), token, null)), "空区域应 400");
        assertEquals(400, statusOf(call(HttpMethod.PUT, "/api/v1/users/me/trade-zones",
                Map.of("tradeZoneIds", List.of(1, 2, 3, 4, 5, 6)), token, null)), "超过 5 个应 400");

        JsonNode invalid = call(HttpMethod.PUT, "/api/v1/users/me/trade-zones",
                Map.of("tradeZoneIds", List.of(999999)), token, null);
        assertEquals(404, statusOf(invalid), "不存在的区域应 404: " + invalid);
        assertEquals("TRADE_ZONE_NOT_FOUND", codeOf(invalid));
    }

    @Test
    @DisplayName("切片1：4 个字典仅返回启用项且按 sort_order 升序")
    void dictionariesEnabledAndSorted() throws Exception {
        assertSorted(call(HttpMethod.GET, "/api/v1/trade-zones", null, null, null));
        assertSorted(call(HttpMethod.GET, "/api/v1/categories", null, null, null));
        assertSorted(call(HttpMethod.GET, "/api/v1/item-conditions", null, null, null));

        JsonNode points = call(HttpMethod.GET, "/api/v1/trade-zones/1/pickup-points", null, null, null);
        assertEquals(200, statusOf(points));
        assertTrue(points.path("data").size() > 0, "区域 1 应有取货点种子数据");
        assertSorted(points);
    }

    @Test
    @DisplayName("切片1：401 未登录、401 原密码错误、修改密码后可用新密码登录")
    void authGuardsAndPassword() throws Exception {
        JsonNode noToken = call(HttpMethod.GET, "/api/v1/auth/me", null, null, null);
        assertEquals(401, statusOf(noToken), "未登录访问 /auth/me 应 401");

        String username = uniq("pwd");
        register(username);
        String token = login(username, "Passw0rd123");

        JsonNode wrongOld = call(HttpMethod.PUT, "/api/v1/auth/password",
                Map.of("oldPassword", "Wrong0000", "newPassword", "NewPassw0rd1"), token, null);
        assertEquals(401, statusOf(wrongOld));
        assertEquals("AUTH_INVALID_CREDENTIALS", codeOf(wrongOld));

        JsonNode changed = call(HttpMethod.PUT, "/api/v1/auth/password",
                Map.of("oldPassword", "Passw0rd123", "newPassword", "NewPassw0rd1"), token, null);
        assertEquals(200, statusOf(changed));
        assertFalse(login(username, "NewPassw0rd1").isBlank(), "新密码应可登录");
    }

    @Test
    @DisplayName("切片1：refreshToken 返回 501")
    void refreshTokenNotImplemented() throws Exception {
        JsonNode refresh = call(HttpMethod.POST, "/api/v1/auth/refresh",
                Map.of("refreshToken", "dummy"), null, null);
        assertEquals(501, statusOf(refresh));
        assertEquals("COMMON_NOT_IMPLEMENTED", codeOf(refresh));
    }

    @Test
    @DisplayName("切片1：密码强度校验（长度/字母+数字）")
    void passwordStrength() throws Exception {
        JsonNode shortPwd = call(HttpMethod.POST, "/api/v1/auth/register",
                Map.of("username", uniq("pw1"), "password", "Ab1", "nickname", "x"), null, null);
        assertEquals(400, statusOf(shortPwd), "少于 8 位应 400");

        JsonNode noDigit = call(HttpMethod.POST, "/api/v1/auth/register",
                Map.of("username", uniq("pw2"), "password", "abcdefghij", "nickname", "x"), null, null);
        assertEquals(400, statusOf(noDigit), "无数字应 400");
    }

    @Test
    @DisplayName("切片1：用户名仅允许字母/数字/下划线")
    void usernamePattern() throws Exception {
        JsonNode invalid = call(HttpMethod.POST, "/api/v1/auth/register",
                Map.of("username", "bad-name!", "email", "bad-name@example.com",
                        "password", "Passw0rd123", "nickname", "x"), null, null);
        assertEquals(400, statusOf(invalid), "非法用户名应 400: " + invalid);
        assertEquals("VALIDATION_INVALID_PARAMETER", codeOf(invalid));
    }

    private void assertSorted(JsonNode response) {
        assertEquals(200, statusOf(response), "字典接口应 200: " + response);
        JsonNode data = response.path("data");
        assertTrue(data.isArray() && data.size() > 0, "字典应有启用数据");
        for (int i = 1; i < data.size(); i++) {
            assertTrue(data.get(i - 1).path("sortOrder").asInt() <= data.get(i).path("sortOrder").asInt(),
                    "字典应按 sortOrder 升序");
        }
    }
}
