package com.jc2001.campustrade.config;
import com.jc2001.campustrade.service.InternalTaskService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.*;
@Configuration @EnableScheduling @ConditionalOnProperty(name="app.tasks.enabled",havingValue="true",matchIfMissing=true) public class TaskSchedulingConfig {
    private final InternalTaskService tasks;
    public TaskSchedulingConfig(InternalTaskService tasks) {
        this.tasks=tasks;
    }
    @Scheduled(fixedDelayString="${app.tasks.interval-ms:60000}",initialDelayString="${app.tasks.initial-delay-ms:60000}") public void orderTimeout() {
        tasks.runOrderTimeoutReleaseTask();
    }
    @Scheduled(fixedDelayString="${app.tasks.interval-ms:60000}",initialDelayString="${app.tasks.initial-delay-ms:60000}") public void swapExpiry() {
        tasks.runSwapProposalExpireTask();
    }
    @Scheduled(fixedDelayString="${app.tasks.interval-ms:60000}",initialDelayString="${app.tasks.initial-delay-ms:60000}") public void penaltyExpiry() {
        tasks.runPenaltyAutoUnbanTask();
    }
    @Scheduled(fixedDelayString="${app.tasks.interval-ms:60000}",initialDelayString="${app.tasks.initial-delay-ms:60000}") public void reviewClosure() {
        tasks.runReviewWindowCloseTask();
    }
}
