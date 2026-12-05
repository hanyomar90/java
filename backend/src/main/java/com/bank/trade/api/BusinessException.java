package com.bank.trade.api;

/** A rule was broken. Shown to the user as is, so the message must be plain language. */
public class BusinessException extends RuntimeException {
    private final int status;
    public BusinessException(String message) { this(409, message); }
    public BusinessException(int status, String message) { super(message); this.status = status; }
    public int status() { return status; }
}
